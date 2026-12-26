import { DataTypes } from "sequelize";
import { sequelize } from "../helper/database.js";

export const User = sequelize.define("User", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  name: { type: DataTypes.STRING(100), allowNull: false },
  email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  passwordHash: { type: DataTypes.STRING(100), allowNull: false },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  lastOrganizationId: { type: DataTypes.UUID, allowNull: true },
  lastLoginAt: { type: DataTypes.DATE, allowNull: true },
  deactivatedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: "users" });
