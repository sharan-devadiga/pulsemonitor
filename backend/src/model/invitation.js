import { DataTypes } from "sequelize";
import { sequelize } from "../helper/database.js";
import { INVITE_ROLES } from "../config/constants.js";

export const Invitation = sequelize.define("Invitation", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  email: { type: DataTypes.STRING(255), allowNull: false },
  role: { type: DataTypes.STRING(20), allowNull: false, validate: { isIn: [INVITE_ROLES] } },
  tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
  invitedBy: { type: DataTypes.UUID, allowNull: true },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  acceptedAt: { type: DataTypes.DATE, allowNull: true },
  revokedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: "invitations" });
