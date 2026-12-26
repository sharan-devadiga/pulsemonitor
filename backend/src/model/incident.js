import { DataTypes } from "sequelize";
import { sequelize } from "../helper/database.js";
import { INCIDENT_STATUS } from "../config/constants.js";

export const Incident = sequelize.define("Incident", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  monitorId: { type: DataTypes.UUID, allowNull: false },
  status: { type: DataTypes.STRING(15), allowNull: false, defaultValue: INCIDENT_STATUS.OPEN },
  title: { type: DataTypes.STRING(200), allowNull: false },
  startedAt: { type: DataTypes.DATE, allowNull: false },
  resolvedAt: { type: DataTypes.DATE, allowNull: true },
  resolutionType: { type: DataTypes.STRING(10), allowNull: true },
  resolutionNote: { type: DataTypes.TEXT, allowNull: true },
  acknowledgedAt: { type: DataTypes.DATE, allowNull: true },
  acknowledgedBy: { type: DataTypes.UUID, allowNull: true },
  resolvedBy: { type: DataTypes.UUID, allowNull: true },
  lastErrorCode: { type: DataTypes.STRING(40), allowNull: true },
  failedChecks: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, { tableName: "incidents" });
