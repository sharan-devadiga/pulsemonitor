import { sequelize } from "../helper/database.js";
import { User } from "./user.js";
import { Organization } from "./organization.js";
import { OrganizationMember } from "./organizationMember.js";
import { Invitation } from "./invitation.js";
import { Monitor } from "./monitor.js";
import { MonitorHeader } from "./monitorHeader.js";
import { MonitoringResult } from "./monitoringResult.js";
import { Incident } from "./incident.js";
import { NotificationPreference } from "./notificationPreference.js";
import { NotificationLog } from "./notificationLog.js";
import { RefreshToken } from "./refreshToken.js";
import { PasswordResetToken } from "./passwordResetToken.js";
import { AuditLog } from "./auditLog.js";

User.hasMany(OrganizationMember, { foreignKey: "userId", onDelete: "CASCADE" });
OrganizationMember.belongsTo(User, { foreignKey: "userId" });

Organization.hasMany(OrganizationMember, { foreignKey: "organizationId", onDelete: "CASCADE" });
OrganizationMember.belongsTo(Organization, { foreignKey: "organizationId" });

Organization.hasMany(Invitation, { foreignKey: "organizationId", onDelete: "CASCADE" });
Invitation.belongsTo(Organization, { foreignKey: "organizationId" });
Invitation.belongsTo(User, { as: "inviter", foreignKey: "invitedBy" });

Organization.hasMany(Monitor, { foreignKey: "organizationId", onDelete: "CASCADE" });
Monitor.belongsTo(Organization, { foreignKey: "organizationId" });

Monitor.hasMany(MonitorHeader, { foreignKey: "monitorId", onDelete: "CASCADE" });
MonitorHeader.belongsTo(Monitor, { foreignKey: "monitorId" });

Monitor.hasMany(MonitoringResult, { foreignKey: "monitorId", onDelete: "CASCADE" });
MonitoringResult.belongsTo(Monitor, { foreignKey: "monitorId" });

Monitor.hasMany(Incident, { foreignKey: "monitorId", onDelete: "CASCADE" });
Incident.belongsTo(Monitor, { foreignKey: "monitorId" });
Organization.hasMany(Incident, { foreignKey: "organizationId", onDelete: "CASCADE" });

Incident.hasMany(MonitoringResult, { foreignKey: "incidentId", onDelete: "SET NULL" });
MonitoringResult.belongsTo(Incident, { foreignKey: "incidentId" });

User.hasMany(NotificationPreference, { foreignKey: "userId", onDelete: "CASCADE" });
NotificationPreference.belongsTo(User, { foreignKey: "userId" });
Organization.hasMany(NotificationPreference, { foreignKey: "organizationId", onDelete: "CASCADE" });

Organization.hasMany(NotificationLog, { foreignKey: "organizationId", onDelete: "CASCADE" });
NotificationLog.belongsTo(Incident, { foreignKey: "incidentId" });
NotificationLog.belongsTo(Monitor, { foreignKey: "monitorId" });

User.hasMany(RefreshToken, { foreignKey: "userId", onDelete: "CASCADE" });
RefreshToken.belongsTo(User, { foreignKey: "userId" });

User.hasMany(PasswordResetToken, { foreignKey: "userId", onDelete: "CASCADE" });
PasswordResetToken.belongsTo(User, { foreignKey: "userId" });

export {
  sequelize,
  User,
  Organization,
  OrganizationMember,
  Invitation,
  Monitor,
  MonitorHeader,
  MonitoringResult,
  Incident,
  NotificationPreference,
  NotificationLog,
  RefreshToken,
  PasswordResetToken,
  AuditLog,
};
