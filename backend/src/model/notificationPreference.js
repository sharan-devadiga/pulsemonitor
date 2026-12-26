import { DataTypes } from "sequelize";
import { sequelize } from "../helper/database.js";

export const NotificationPreference = sequelize.define("NotificationPreference", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  emailEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  onDown: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  onRecovery: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  onIncidentCreated: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  onIncidentResolved: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { tableName: "notification_preferences" });
