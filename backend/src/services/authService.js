import { randomUUID } from "node:crypto";
import { Op, QueryTypes } from "sequelize";
import { env } from "../config/env.js";
import { ROLE, TOKEN } from "../config/constants.js";
import { RESPONSE } from "../config/global.js";
import { AppError } from "../helper/appError.js";
import { randomToken, sha256 } from "../helper/crypto.js";
import { sequelize } from "../helper/database.js";
import { logger } from "../helper/logger.js";
import { mailer } from "../helper/mailer.js";
import { comparePassword, hashPassword } from "../helper/password.js";
import { signAccessToken } from "../helper/token.js";
import {
  Organization,
  OrganizationMember,
  PasswordResetToken,
  RefreshToken,
  User,
} from "../model/index.js";
import { passwordResetEmail } from "../notifications/templates/authEmails.js";
import {
  countOtherOwners,
  createPersonalOrganization,
  listOrganizationsForUser,
  toOrganizationView,
} from "./organizationService.js";
import { conflict, fieldError, unauthorized } from "./serviceErrors.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const dummyHash = await hashPassword(randomToken(16));

const invalidCredentials = () => unauthorized("Invalid email or password");

export const toUserView = (user) => ({ id: user.id, name: user.name, email: user.email });

const issueSession = async (userId, meta, { familyId = randomUUID(), transaction } = {}) => {
  const refreshToken = randomToken(48);
  await RefreshToken.create(
    {
      userId,
      familyId,
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(Date.now() + env.refreshTokenDays * DAY_MS),
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    },
    { transaction },
  );
  return { accessToken: signAccessToken(userId), refreshToken };
};

const revokeFamily = (familyId) =>
  RefreshToken.update({ revokedAt: new Date() }, { where: { familyId, revokedAt: null } });

const revokeAllSessions = (userId, { exceptFamilyId, transaction } = {}) =>
  RefreshToken.update(
    { revokedAt: new Date() },
    {
      where: {
        userId,
        revokedAt: null,
        ...(exceptFamilyId ? { familyId: { [Op.ne]: exceptFamilyId } } : {}),
      },
      transaction,
    },
  );

const findActiveUserWithPassword = async (userId, password, field) => {
  const user = await User.findOne({ where: { id: userId, isActive: true } });
  if (!user) throw unauthorized();
  if (!(await comparePassword(password, user.passwordHash))) {
    throw fieldError(field, "Password is incorrect");
  }
  return user;
};

export const registerUser = async ({ name, email, password }, meta) => {
  const passwordHash = await hashPassword(password);

  return sequelize.transaction(async (transaction) => {
    const existing = await User.findOne({ where: { email }, attributes: ["id"], transaction });
    if (existing) throw new AppError(RESPONSE.ALREADY_EXISTS, "Email");

    const user = await User.create({ name, email, passwordHash }, { transaction });
    const organization = await createPersonalOrganization(user, transaction);
    await user.update({ lastOrganizationId: organization.id }, { transaction });
    const session = await issueSession(user.id, meta, { transaction });

    return {
      user: toUserView(user),
      organization: toOrganizationView(organization, ROLE.OWNER),
      ...session,
    };
  });
};

export const loginUser = async ({ email, password }, meta) => {
  const user = await User.findOne({ where: { email } });
  const passwordMatches = await comparePassword(password, user ? user.passwordHash : dummyHash);
  if (!user || !passwordMatches || !user.isActive) throw invalidCredentials();

  await user.update({ lastLoginAt: new Date() });
  const organizations = await listOrganizationsForUser(user.id);
  const lastKnown = organizations.some((item) => item.id === user.lastOrganizationId);
  const session = await issueSession(user.id, meta);

  return {
    user: toUserView(user),
    organizations,
    lastOrganizationId: lastKnown ? user.lastOrganizationId : (organizations[0]?.id ?? null),
    ...session,
  };
};

export const refreshSession = async (rawToken, meta) => {
  if (!rawToken) throw unauthorized();

  const token = await RefreshToken.findOne({ where: { tokenHash: sha256(rawToken) } });
  if (!token) throw unauthorized();

  if (token.usedAt || token.revokedAt) {
    await revokeFamily(token.familyId);
    throw unauthorized();
  }
  if (token.expiresAt <= new Date()) throw unauthorized();

  const session = await sequelize.transaction(async (transaction) => {
    const [claimed] = await RefreshToken.update(
      { usedAt: new Date() },
      { where: { id: token.id, usedAt: null, revokedAt: null }, transaction },
    );
    if (!claimed) return null;

    const user = await User.findOne({
      where: { id: token.userId, isActive: true },
      attributes: ["id"],
      transaction,
    });
    if (!user) return null;

    return issueSession(token.userId, meta, { familyId: token.familyId, transaction });
  });

  if (!session) {
    await revokeFamily(token.familyId);
    throw unauthorized();
  }
  return session;
};

export const logoutSession = async (rawToken) => {
  if (!rawToken) return;
  const token = await RefreshToken.findOne({
    where: { tokenHash: sha256(rawToken) },
    attributes: ["familyId"],
  });
  if (token) await revokeFamily(token.familyId);
};

export const logoutAllSessions = (userId) => revokeAllSessions(userId);

export const getProfile = async (user) => ({
  user: toUserView(user),
  organizations: await listOrganizationsForUser(user.id),
});

export const updateProfile = async (userId, { name }) => {
  const user = await User.findByPk(userId);
  await user.update({ name });
  return toUserView(user);
};

const sendResetEmail = async (user, token) => {
  const message = passwordResetEmail({
    name: user.name,
    url: `${env.frontendUrl}/reset-password?token=${token}`,
    minutes: TOKEN.RESET_MINUTES,
  });
  await mailer.sendMail({ to: user.email, ...message });
};

export const requestPasswordReset = async ({ email }) => {
  const user = await User.findOne({ where: { email, isActive: true } });
  if (!user) return;

  const token = randomToken(32);
  await sequelize.transaction(async (transaction) => {
    await PasswordResetToken.update(
      { usedAt: new Date() },
      { where: { userId: user.id, usedAt: null }, transaction },
    );
    await PasswordResetToken.create(
      {
        userId: user.id,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + TOKEN.RESET_MINUTES * 60 * 1000),
      },
      { transaction },
    );
  });

  sendResetEmail(user, token).catch((error) =>
    logger.error({ err: error, userId: user.id }, "Failed to send password reset email"),
  );
};

export const resetPassword = async ({ token, password }) => {
  const passwordHash = await hashPassword(password);

  await sequelize.transaction(async (transaction) => {
    const rows = await sequelize.query(
      `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE token_hash = :tokenHash AND used_at IS NULL AND expires_at > NOW()
       RETURNING user_id AS "userId"`,
      { replacements: { tokenHash: sha256(token) }, type: QueryTypes.SELECT, transaction },
    );
    if (!rows.length) {
      throw new AppError({ ...RESPONSE.VALIDATION_FAILED, message: "Reset token is invalid or expired" });
    }

    const { userId } = rows[0];
    await User.update({ passwordHash }, { where: { id: userId }, transaction });
    await PasswordResetToken.update(
      { usedAt: new Date() },
      { where: { userId, usedAt: null }, transaction },
    );
    await revokeAllSessions(userId, { transaction });
  });
};

export const changePassword = async (userId, { currentPassword, newPassword }, rawRefreshToken) => {
  const user = await findActiveUserWithPassword(userId, currentPassword, "currentPassword");
  if (await comparePassword(newPassword, user.passwordHash)) {
    throw fieldError("newPassword", "New password must be different from the current password");
  }

  const passwordHash = await hashPassword(newPassword);
  const currentToken = rawRefreshToken
    ? await RefreshToken.findOne({
        where: { tokenHash: sha256(rawRefreshToken), userId, revokedAt: null },
        attributes: ["familyId"],
      })
    : null;

  await sequelize.transaction(async (transaction) => {
    await user.update({ passwordHash }, { transaction });
    await revokeAllSessions(userId, { exceptFamilyId: currentToken?.familyId, transaction });
  });
};

export const deactivateAccount = async (userId, { password }) => {
  const user = await findActiveUserWithPassword(userId, password, "password");

  await sequelize.transaction(async (transaction) => {
    const owned = await OrganizationMember.findAll({
      where: { userId, role: ROLE.OWNER },
      include: [{ model: Organization, required: true }],
      transaction,
    });

    const deletable = [];
    for (const membership of owned) {
      const organization = membership.Organization;
      const memberCount = await OrganizationMember.count({
        where: { organizationId: organization.id },
        transaction,
      });
      if (organization.isPersonal || memberCount === 1) {
        deletable.push(organization.id);
        continue;
      }
      if ((await countOtherOwners(organization.id, userId, transaction)) === 0) {
        throw conflict(`Transfer ownership of ${organization.name} before deactivating your account`);
      }
    }

    if (deletable.length) {
      await Organization.destroy({ where: { id: deletable }, transaction });
    }
    await revokeAllSessions(userId, { transaction });
    await user.update(
      { isActive: false, deactivatedAt: new Date(), lastOrganizationId: null },
      { transaction },
    );
  });
};

export const reactivateAccount = async ({ email, password }) => {
  const user = await User.findOne({ where: { email } });
  const passwordMatches = await comparePassword(password, user ? user.passwordHash : dummyHash);
  if (!user || !passwordMatches) throw invalidCredentials();
  if (user.isActive) return;

  await sequelize.transaction(async (transaction) => {
    await user.update({ isActive: true, deactivatedAt: null }, { transaction });
    const personal = await OrganizationMember.findOne({
      where: { userId: user.id },
      include: [{ model: Organization, where: { isPersonal: true }, required: true }],
      transaction,
    });
    if (!personal) {
      const organization = await createPersonalOrganization(user, transaction);
      await user.update({ lastOrganizationId: organization.id }, { transaction });
    }
  });
};
