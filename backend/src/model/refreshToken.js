import { DataTypes } from "sequelize";
import { sequelize } from "../helper/database.js";

export const RefreshToken = sequelize.define("RefreshToken", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  familyId: { type: DataTypes.UUID, allowNull: false },
  tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  usedAt: { type: DataTypes.DATE, allowNull: true },
  revokedAt: { type: DataTypes.DATE, allowNull: true },
  userAgent: { type: DataTypes.STRING(255), allowNull: true },
  ipAddress: { type: DataTypes.STRING(45), allowNull: true },
}, { tableName: "refresh_tokens", updatedAt: false });
