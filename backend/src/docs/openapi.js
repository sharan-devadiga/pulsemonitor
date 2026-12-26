const toSchema = (fields) => {
  const properties = {};
  const required = [];
  for (const [name, spec] of Object.entries(fields)) {
    const optional = spec.endsWith("?");
    const type = optional ? spec.slice(0, -1) : spec;
    properties[name] = type === "array" ? { type: "array", items: { type: "object" } } : { type };
    if (!optional) required.push(name);
  }
  return { type: "object", properties, ...(required.length ? { required } : {}) };
};

const monitorFields = {
  name: "string",
  url: "string",
  method: "string?",
  requestBody: "string?",
  intervalSeconds: "integer?",
  timeoutMs: "integer?",
  expectedStatusCodes: "array?",
  expectedContent: "string?",
  headers: "array?",
};

const pagination = ["page", "limit"];
const period = ["period", "from", "to"];

const routes = [
  ["post", "/auth/register", "Auth", "Register and create a personal organization", { body: { name: "string", email: "string", password: "string" } }],
  ["post", "/auth/login", "Auth", "Sign in", { body: { email: "string", password: "string" } }],
  ["post", "/auth/refresh", "Auth", "Rotate the refresh token (cookie and CSRF header)", { csrf: true }],
  ["post", "/auth/logout", "Auth", "Sign out of this session", { csrf: true }],
  ["post", "/auth/logout-all", "Auth", "Sign out on every device", { auth: true, csrf: true }],
  ["post", "/auth/forgot-password", "Auth", "Email a password reset link", { body: { email: "string" } }],
  ["post", "/auth/reset-password", "Auth", "Set a new password with a reset token", { body: { token: "string", password: "string" } }],
  ["get", "/auth/me", "Auth", "Current user and organizations", { auth: true }],
  ["patch", "/auth/me", "Auth", "Update the profile", { auth: true, body: { name: "string" } }],
  ["post", "/auth/change-password", "Auth", "Change the password", { auth: true, body: { currentPassword: "string", newPassword: "string" } }],
  ["post", "/auth/deactivate", "Auth", "Deactivate the account", { auth: true, body: { password: "string" } }],
  ["post", "/auth/reactivate", "Auth", "Reactivate a deactivated account", { body: { email: "string", password: "string" } }],

  ["get", "/organizations", "Organizations", "Organizations of the current user", { auth: true }],
  ["post", "/organizations", "Organizations", "Create an organization", { auth: true, body: { name: "string" } }],
  ["post", "/organizations/switch", "Organizations", "Switch the active organization", { auth: true, body: { organizationId: "string" } }],
  ["get", "/organizations/current", "Organizations", "Current organization with settings", { org: true }],
  ["patch", "/organizations/current", "Organizations", "Update name, thresholds or retention", { org: true, roles: "owner, admin", body: { name: "string?", failureThreshold: "integer?", recoveryThreshold: "integer?", retentionDays: "integer?" } }],
  ["delete", "/organizations/current", "Organizations", "Delete the organization", { org: true, roles: "owner", body: { confirmName: "string" } }],
  ["post", "/organizations/current/leave", "Organizations", "Leave the organization", { org: true }],
  ["get", "/organizations/current/members", "Members", "List members", { org: true }],
  ["patch", "/organizations/current/members/{userId}", "Members", "Change a member role", { org: true, roles: "owner, admin", body: { role: "string" } }],
  ["delete", "/organizations/current/members/{userId}", "Members", "Remove a member", { org: true, roles: "owner, admin" }],
  ["get", "/organizations/current/invitations", "Invitations", "List invitations", { org: true, roles: "owner, admin" }],
  ["post", "/organizations/current/invitations", "Invitations", "Invite by email", { org: true, roles: "owner, admin", body: { email: "string", role: "string" } }],
  ["delete", "/organizations/current/invitations/{id}", "Invitations", "Revoke an invitation", { org: true, roles: "owner, admin" }],
  ["post", "/invitations/accept", "Invitations", "Accept an invitation", { auth: true, body: { token: "string" } }],

  ["get", "/monitors", "Monitors", "List monitors", { org: true, query: ["search", "status", "paused", ...pagination] }],
  ["post", "/monitors", "Monitors", "Create a monitor", { org: true, roles: "owner, admin, member", body: monitorFields }],
  ["post", "/monitors/test", "Monitors", "Run a check without saving", { org: true, roles: "owner, admin, member", body: { url: "string", method: "string?", requestBody: "string?", timeoutMs: "integer?", expectedStatusCodes: "array?", expectedContent: "string?", headers: "array?" } }],
  ["get", "/monitors/{id}", "Monitors", "Monitor with its open incident", { org: true }],
  ["patch", "/monitors/{id}", "Monitors", "Update a monitor", { org: true, roles: "owner, admin, member", body: Object.fromEntries(Object.entries(monitorFields).map(([key, value]) => [key, value.endsWith("?") ? value : `${value}?`])) }],
  ["delete", "/monitors/{id}", "Monitors", "Delete a monitor", { org: true, roles: "owner, admin" }],
  ["post", "/monitors/{id}/pause", "Monitors", "Pause checks", { org: true, roles: "owner, admin, member" }],
  ["post", "/monitors/{id}/resume", "Monitors", "Resume checks", { org: true, roles: "owner, admin, member" }],
  ["post", "/monitors/{id}/check", "Monitors", "Run and store a manual check", { org: true, roles: "owner, admin, member" }],
  ["get", "/monitors/{id}/results", "Monitors", "Check history", { org: true, query: [...pagination, "from", "to", "success"] }],
  ["get", "/monitors/{id}/analytics", "Analytics", "Uptime and response time for one monitor", { org: true, query: period }],

  ["get", "/incidents", "Incidents", "List incidents", { org: true, query: ["status", "monitorId", "from", "to", ...pagination] }],
  ["get", "/incidents/{id}", "Incidents", "Incident with timeline and failed checks", { org: true }],
  ["post", "/incidents/{id}/acknowledge", "Incidents", "Start investigating", { org: true, roles: "owner, admin, member" }],
  ["post", "/incidents/{id}/resolve", "Incidents", "Resolve manually", { org: true, roles: "owner, admin, member", body: { note: "string?" } }],

  ["get", "/analytics/dashboard", "Analytics", "Organization dashboard", { org: true, query: period }],

  ["get", "/notifications/preferences", "Notifications", "Own alert preferences", { org: true }],
  ["put", "/notifications/preferences", "Notifications", "Update alert preferences", { org: true, body: { emailEnabled: "boolean?", onDown: "boolean?", onRecovery: "boolean?", onIncidentCreated: "boolean?", onIncidentResolved: "boolean?" } }],
  ["get", "/notifications/logs", "Notifications", "Delivery log", { org: true, roles: "owner, admin", query: ["status", "eventType", ...pagination] }],

  ["get", "/health", "Health", "Process is up", {}],
  ["get", "/health/ready", "Health", "Database and Redis are reachable", {}],
];

const buildOperation = ([method, path, tag, summary, options]) => {
  const parameters = [...(path.match(/\{(\w+)\}/g) || []).map((match) => ({ name: match.slice(1, -1), in: "path", required: true, schema: { type: "string" } }))];
  if (options.org) {
    parameters.push({ name: "X-Organization-Id", in: "header", required: true, schema: { type: "string", format: "uuid" } });
  }
  if (options.csrf) {
    parameters.push({ name: "X-CSRF-Token", in: "header", required: true, schema: { type: "string" } });
  }
  for (const name of options.query || []) {
    parameters.push({ name, in: "query", schema: { type: "string" } });
  }

  const protectedRoute = options.auth || options.org;
  return {
    tags: [tag],
    summary: options.roles ? `${summary} (${options.roles})` : summary,
    parameters,
    ...(options.body
      ? { requestBody: { required: true, content: { "application/json": { schema: toSchema(options.body) } } } }
      : {}),
    ...(protectedRoute ? { security: [{ bearerAuth: [] }] } : {}),
    responses: {
      200: { description: "Success", content: { "application/json": { schema: { $ref: "#/components/schemas/Envelope" } } } },
      400: { description: "Validation failed" },
      ...(protectedRoute ? { 401: { description: "Unauthorized" }, 403: { description: "Access denied" } } : {}),
      404: { description: "Not found" },
    },
  };
};

const paths = {};
for (const route of routes) {
  const [method, path] = route;
  paths[path] = { ...paths[path], [method]: buildOperation(route) };
}

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "PulseMonitor API",
    version: "1.0.0",
    description: "Multi-tenant API monitoring. Every response uses the envelope responseCode, responseMessage, responseData.",
  },
  servers: [{ url: "/api/v1" }],
  tags: [...new Set(routes.map((route) => route[2]))].map((name) => ({ name })),
  paths,
  components: {
    securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
    schemas: {
      Envelope: {
        type: "object",
        properties: {
          responseCode: { type: "integer" },
          responseMessage: { type: "string" },
          responseData: { type: "object" },
        },
      },
    },
  },
};
