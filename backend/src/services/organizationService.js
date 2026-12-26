import { Op } from "sequelize";
import { ROLE } from "../config/constants.js";
import { sequelize } from "../helper/database.js";
import { makeSlug } from "../helper/slug.js";
import { scoped } from "../helper/tenant.js";
import {
  NotificationPreference,
  Organization,
  OrganizationMember,
  User,
} from "../model/index.js";
import { badRequest, conflict, forbidden, notFound } from "./serviceErrors.js";

export const toOrganizationView = (organization, role) => ({
  id: organization.id,
  name: organization.name,
  slug: organization.slug,
  isPersonal: organization.isPersonal,
  role,
});

const toDetailView = (organization, role, memberCount) => ({
  ...toOrganizationView(organization, role),
  failureThreshold: organization.failureThreshold,
  recoveryThreshold: organization.recoveryThreshold,
  retentionDays: organization.retentionDays,
  memberCount,
});

export const createOrganization = async ({ name, userId, isPersonal = false }, transaction) => {
  const organization = await Organization.create(
    { name, slug: makeSlug(name), isPersonal, createdBy: userId },
    { transaction },
  );
  await OrganizationMember.create(
    { organizationId: organization.id, userId, role: ROLE.OWNER },
    { transaction },
  );
  return organization;
};

export const createPersonalOrganization = (user, transaction) =>
  createOrganization(
    { name: `${user.name}'s Workspace`.slice(0, 100), userId: user.id, isPersonal: true },
    transaction,
  );

export const listOrganizationsForUser = async (userId, transaction) => {
  const memberships = await OrganizationMember.findAll({
    where: { userId },
    include: [{ model: Organization, required: true }],
    transaction,
  });
  return memberships
    .map((membership) => toOrganizationView(membership.Organization, membership.role))
    .sort((a, b) => a.name.localeCompare(b.name));
};

export const createOrganizationForUser = async (user, name) => {
  const organization = await sequelize.transaction((transaction) =>
    createOrganization({ name, userId: user.id }, transaction),
  );
  return toOrganizationView(organization, ROLE.OWNER);
};

export const switchOrganization = async (user, organizationId) => {
  const membership = await OrganizationMember.findOne({
    where: { organizationId, userId: user.id },
    include: [{ model: Organization, required: true }],
  });
  if (!membership) throw forbidden();
  await User.update({ lastOrganizationId: organizationId }, { where: { id: user.id } });
  return toOrganizationView(membership.Organization, membership.role);
};

const loadOrganization = async (org, transaction) => {
  const organization = await Organization.findOne({ where: { id: org.id }, transaction });
  if (!organization) throw notFound("Organization");
  return organization;
};

export const getCurrentOrganization = async (org) => {
  const organization = await loadOrganization(org);
  const memberCount = await OrganizationMember.count({ where: scoped(org.id) });
  return toDetailView(organization, org.role, memberCount);
};

export const updateCurrentOrganization = async (org, changes) => {
  const organization = await loadOrganization(org);
  await organization.update(changes);
  const memberCount = await OrganizationMember.count({ where: scoped(org.id) });
  return toDetailView(organization, org.role, memberCount);
};

export const deleteCurrentOrganization = async (org, confirmName) => {
  const organization = await loadOrganization(org);
  if (organization.isPersonal) {
    throw conflict("A personal organization cannot be deleted");
  }
  if (organization.name !== confirmName) {
    throw badRequest("Confirmation name does not match the organization name");
  }
  await sequelize.transaction(async (transaction) => {
    await Organization.destroy({ where: { id: org.id }, transaction });
  });
};

const toMemberView = (membership, user) => ({
  userId: membership.userId,
  name: user.name,
  email: user.email,
  role: membership.role,
  joinedAt: membership.createdAt,
});

export const listMembers = async (org) => {
  const memberships = await OrganizationMember.findAll({
    where: scoped(org.id),
    include: [{ model: User, attributes: ["id", "name", "email"], required: true }],
    order: [["createdAt", "ASC"]],
  });
  return memberships.map((membership) => toMemberView(membership, membership.User));
};

const lockMembers = (org, transaction) =>
  OrganizationMember.findAll({
    where: scoped(org.id),
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

const detachMember = async (org, userId, transaction) => {
  await OrganizationMember.destroy({
    where: scoped(org.id, { userId }),
    transaction,
  });
  await NotificationPreference.destroy({
    where: scoped(org.id, { userId }),
    transaction,
  });
  await User.update(
    { lastOrganizationId: null },
    { where: { id: userId, lastOrganizationId: org.id }, transaction },
  );
};

export const updateMemberRole = async (org, actor, targetUserId, role) => {
  const actorIsOwner = org.role === ROLE.OWNER;

  await sequelize.transaction(async (transaction) => {
    const members = await lockMembers(org, transaction);
    const target = members.find((member) => member.userId === targetUserId);
    if (!target) throw notFound("Member");

    if (target.role === role) return;
    if (target.role === ROLE.OWNER && !actorIsOwner) throw forbidden();
    if (role === ROLE.OWNER && !actorIsOwner) throw forbidden();

    if (role === ROLE.OWNER) {
      await target.update({ role: ROLE.OWNER }, { transaction });
      const actorMembership = members.find((member) => member.userId === actor.id);
      await actorMembership.update({ role: ROLE.ADMIN }, { transaction });
      return;
    }

    const ownerCount = members.filter((member) => member.role === ROLE.OWNER).length;
    if (target.role === ROLE.OWNER && ownerCount === 1) {
      throw conflict("An organization needs at least one owner");
    }
    await target.update({ role }, { transaction });
  });

  const membership = await OrganizationMember.findOne({
    where: scoped(org.id, { userId: targetUserId }),
    include: [{ model: User, attributes: ["id", "name", "email"], required: true }],
  });
  return toMemberView(membership, membership.User);
};

export const removeMember = async (org, targetUserId) => {
  const actorIsOwner = org.role === ROLE.OWNER;

  await sequelize.transaction(async (transaction) => {
    const members = await lockMembers(org, transaction);
    const target = members.find((member) => member.userId === targetUserId);
    if (!target) throw notFound("Member");

    if (target.role === ROLE.OWNER) {
      if (!actorIsOwner) throw forbidden();
      const ownerCount = members.filter((member) => member.role === ROLE.OWNER).length;
      if (ownerCount === 1) throw conflict("An organization needs at least one owner");
    }
    await detachMember(org, targetUserId, transaction);
  });
};

export const leaveOrganization = async (org, user) => {
  await sequelize.transaction(async (transaction) => {
    const members = await lockMembers(org, transaction);
    const self = members.find((member) => member.userId === user.id);
    if (!self) throw forbidden();

    if (self.role === ROLE.OWNER) {
      const ownerCount = members.filter((member) => member.role === ROLE.OWNER).length;
      if (ownerCount === 1) throw conflict("The last owner cannot leave the organization");
    }
    await detachMember(org, user.id, transaction);
  });
};

export const countOtherOwners = (organizationId, userId, transaction) =>
  OrganizationMember.count({
    where: { organizationId, role: ROLE.OWNER, userId: { [Op.ne]: userId } },
    transaction,
  });
