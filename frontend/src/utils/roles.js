const rank = { viewer: 1, member: 2, admin: 3, owner: 4 };

export const atLeast = (role, minimum) => (rank[role] || 0) >= rank[minimum];

export const can = {
  writeMonitors: (role) => atLeast(role, "member"),
  deleteMonitors: (role) => atLeast(role, "admin"),
  handleIncidents: (role) => atLeast(role, "member"),
  manageMembers: (role) => atLeast(role, "admin"),
  editOrganization: (role) => atLeast(role, "admin"),
  viewNotificationLogs: (role) => atLeast(role, "admin"),
  deleteOrganization: (role) => role === "owner",
};

export const ROLE_OPTIONS = ["owner", "admin", "member", "viewer"];
export const INVITE_ROLE_OPTIONS = ["admin", "member", "viewer"];
