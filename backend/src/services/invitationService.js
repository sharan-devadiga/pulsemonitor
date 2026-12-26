import { Op } from "sequelize";
import { env } from "../config/env.js";
import { TOKEN } from "../config/constants.js";
import { RESPONSE } from "../config/global.js";
import { AppError } from "../helper/appError.js";
import { randomToken, sha256 } from "../helper/crypto.js";
import { sequelize } from "../helper/database.js";
import { logger } from "../helper/logger.js";
import { mailer } from "../helper/mailer.js";
import { scoped } from "../helper/tenant.js";
import { Invitation, Organization, OrganizationMember, User } from "../model/index.js";
import { invitationEmail } from "../notifications/templates/authEmails.js";
import { toOrganizationView } from "./organizationService.js";
import { badRequest, conflict, forbidden, notFound } from "./serviceErrors.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const statusOf = (invitation) => {
  if (invitation.acceptedAt) return "accepted";
  if (invitation.revokedAt) return "revoked";
  if (invitation.expiresAt <= new Date()) return "expired";
  return "pending";
};

const toInvitationView = (invitation) => ({
  id: invitation.id,
  email: invitation.email,
  role: invitation.role,
  status: statusOf(invitation),
  expiresAt: invitation.expiresAt,
  createdAt: invitation.createdAt,
});

export const listInvitations = async (org) => {
  const invitations = await Invitation.findAll({
    where: scoped(org.id),
    order: [["createdAt", "DESC"]],
    limit: 200,
  });
  return invitations.map(toInvitationView);
};

export const createInvitation = async (org, actor, { email, role }) => {
  const organization = await Organization.findOne({ where: { id: org.id } });
  if (!organization) throw notFound("Organization");
  if (organization.isPersonal) {
    throw conflict("A personal organization cannot have other members");
  }

  const existingMember = await OrganizationMember.findOne({
    where: scoped(org.id),
    include: [{ model: User, where: { email }, attributes: [], required: true }],
  });
  if (existingMember) throw new AppError(RESPONSE.ALREADY_EXISTS, "Member");

  const token = randomToken(32);
  const invitation = await sequelize.transaction(async (transaction) => {
    await Invitation.update(
      { revokedAt: new Date() },
      {
        where: scoped(org.id, {
          email,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { [Op.lte]: new Date() },
        }),
        transaction,
      },
    );

    const pending = await Invitation.findOne({
      where: scoped(org.id, { email, acceptedAt: null, revokedAt: null }),
      transaction,
    });
    if (pending) throw new AppError(RESPONSE.ALREADY_EXISTS, "Invitation");

    return Invitation.create(
      {
        organizationId: org.id,
        email,
        role,
        tokenHash: sha256(token),
        invitedBy: actor.id,
        expiresAt: new Date(Date.now() + TOKEN.INVITATION_DAYS * DAY_MS),
      },
      { transaction },
    );
  });

  const message = invitationEmail({
    organizationName: organization.name,
    inviterName: actor.name,
    role,
    url: `${env.frontendUrl}/accept-invitation?token=${token}`,
    days: TOKEN.INVITATION_DAYS,
  });
  try {
    await mailer.sendMail({ to: email, ...message });
  } catch (error) {
    logger.error({ err: error, invitationId: invitation.id }, "Failed to send invitation email");
  }

  return toInvitationView(invitation);
};

export const revokeInvitation = async (org, id) => {
  const invitation = await Invitation.findOne({ where: scoped(org.id, { id }) });
  if (!invitation) throw notFound("Invitation");
  if (invitation.acceptedAt) throw conflict("Invitation was already accepted");
  if (!invitation.revokedAt) await invitation.update({ revokedAt: new Date() });
};

export const acceptInvitation = async (user, token) => {
  return sequelize.transaction(async (transaction) => {
    const invitation = await Invitation.findOne({
      where: { tokenHash: sha256(token) },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (
      !invitation ||
      invitation.acceptedAt ||
      invitation.revokedAt ||
      invitation.expiresAt <= new Date()
    ) {
      throw badRequest("Invitation is invalid or expired");
    }
    if (invitation.email !== user.email) throw forbidden();

    let membership = await OrganizationMember.findOne({
      where: scoped(invitation.organizationId, { userId: user.id }),
      transaction,
    });
    if (!membership) {
      membership = await OrganizationMember.create(
        { organizationId: invitation.organizationId, userId: user.id, role: invitation.role },
        { transaction },
      );
    }

    await invitation.update({ acceptedAt: new Date() }, { transaction });
    await User.update(
      { lastOrganizationId: invitation.organizationId },
      { where: { id: user.id }, transaction },
    );

    const organization = await Organization.findOne({
      where: { id: invitation.organizationId },
      transaction,
    });
    return toOrganizationView(organization, membership.role);
  });
};
