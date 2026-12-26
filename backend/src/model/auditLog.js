import { DataTypes } from "sequelize";
import { sequelize } from "../helper/database.js";

export const AuditLog = sequelize.define("AuditLog", {
  id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: true },
  userId: { type: DataTypes.UUID, allowNull: true },
  action: { type: DataTypes.STRING(60), allowNull: false },
  entityType: { type: DataTypes.STRING(40), allowNull: true },
  entityId: { type: DataTypes.STRING(64), allowNull: true },
  metadata: { type: DataTypes.JSONB, allowNull: true },
  ipAddress: { type: DataTypes.STRING(45), allowNull: true },
}, { tableName: "audit_logs", updatedAt: false });
