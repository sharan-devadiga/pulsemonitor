import { DataTypes } from "sequelize";
import { sequelize } from "../helper/database.js";
import { NOTIFICATION_STATUS } from "../config/constants.js";

export const NotificationLog = sequelize.define("NotificationLog", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: true },
  monitorId: { type: DataTypes.UUID, allowNull: true },
  incidentId: { type: DataTypes.UUID, allowNull: true },
  eventType: { type: DataTypes.STRING(30), allowNull: false },
  channel: { type: DataTypes.STRING(10), allowNull: false, defaultValue: "email" },
  recipient: { type: DataTypes.STRING(255), allowNull: false },
  dedupeKey: { type: DataTypes.STRING(200), allowNull: false, unique: true },
  status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: NOTIFICATION_STATUS.PENDING },
  attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  lastError: { type: DataTypes.STRING(255), allowNull: true },
  sentAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: "notification_logs" });
