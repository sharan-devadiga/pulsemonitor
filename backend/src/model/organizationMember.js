import { DataTypes } from "sequelize";
import { sequelize } from "../helper/database.js";
import { ROLES } from "../config/constants.js";

export const OrganizationMember = sequelize.define("OrganizationMember", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  role: { type: DataTypes.STRING(20), allowNull: false, validate: { isIn: [ROLES.ALL] } },
}, { tableName: "organization_members" });
