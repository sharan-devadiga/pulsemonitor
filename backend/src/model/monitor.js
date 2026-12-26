import { DataTypes } from "sequelize";
import { sequelize } from "../helper/database.js";
import { HTTP_METHODS, MONITOR_STATUS } from "../config/constants.js";

export const Monitor = sequelize.define("Monitor", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING(100), allowNull: false },
  url: { type: DataTypes.STRING(2048), allowNull: false },
  method: { type: DataTypes.STRING(10), allowNull: false, defaultValue: "GET", validate: { isIn: [HTTP_METHODS] } },
  requestBody: { type: DataTypes.TEXT, allowNull: true },
  intervalSeconds: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 300 },
  timeoutMs: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 10000 },
  expectedStatusCodes: { type: DataTypes.ARRAY(DataTypes.INTEGER), allowNull: false, defaultValue: [200] },
  expectedContent: { type: DataTypes.STRING(255), allowNull: true },
  isPaused: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: MONITOR_STATUS.UNKNOWN },
  consecutiveFailures: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  consecutiveSuccesses: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  lastCheckedAt: { type: DataTypes.DATE, allowNull: true },
  lastStatusChangeAt: { type: DataTypes.DATE, allowNull: true },
  nextCheckAt: { type: DataTypes.DATE, allowNull: true },
  claimedAt: { type: DataTypes.DATE, allowNull: true },
  claimToken: { type: DataTypes.STRING(64), allowNull: true },
  claimExpiresAt: { type: DataTypes.DATE, allowNull: true },
  createdBy: { type: DataTypes.UUID, allowNull: true },
}, { tableName: "monitors" });
