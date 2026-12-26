import { DataTypes } from "sequelize";
import { sequelize } from "../helper/database.js";
import { ORG_DEFAULTS } from "../config/constants.js";

export const Organization = sequelize.define("Organization", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  name: { type: DataTypes.STRING(100), allowNull: false },
  slug: { type: DataTypes.STRING(60), allowNull: false, unique: true },
  isPersonal: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  failureThreshold: { type: DataTypes.INTEGER, allowNull: false, defaultValue: ORG_DEFAULTS.FAILURE_THRESHOLD },
  recoveryThreshold: { type: DataTypes.INTEGER, allowNull: false, defaultValue: ORG_DEFAULTS.RECOVERY_THRESHOLD },
  retentionDays: { type: DataTypes.INTEGER, allowNull: false, defaultValue: ORG_DEFAULTS.RETENTION_DAYS },
  createdBy: { type: DataTypes.UUID, allowNull: true },
}, { tableName: "organizations" });
