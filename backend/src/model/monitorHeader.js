import { DataTypes } from "sequelize";
import { sequelize } from "../helper/database.js";

export const MonitorHeader = sequelize.define("MonitorHeader", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  monitorId: { type: DataTypes.UUID, allowNull: false },
  headerName: { type: DataTypes.STRING(100), allowNull: false },
  headerValueEncrypted: { type: DataTypes.TEXT, allowNull: false },
}, { tableName: "monitor_headers" });
