import { DataTypes } from "sequelize";
import { sequelize } from "../helper/database.js";
import { TRIGGER } from "../config/constants.js";

export const MonitoringResult = sequelize.define("MonitoringResult", {
  id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
  monitorId: { type: DataTypes.UUID, allowNull: false },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  incidentId: { type: DataTypes.UUID, allowNull: true },
  isSuccess: { type: DataTypes.BOOLEAN, allowNull: false },
  statusCode: { type: DataTypes.INTEGER, allowNull: true },
  responseTimeMs: { type: DataTypes.INTEGER, allowNull: true },
  errorCode: { type: DataTypes.STRING(40), allowNull: true },
  errorMessage: { type: DataTypes.STRING(255), allowNull: true },
  trigger: { type: DataTypes.STRING(12), allowNull: false, defaultValue: TRIGGER.SCHEDULED },
  checkedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
}, { tableName: "monitoring_results", updatedAt: false, createdAt: false });
