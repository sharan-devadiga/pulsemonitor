export const emailRegex =
  /^[a-z0-9!#$%&'*+\/=?^_`{|}~.-]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i;

export const passwordRegex =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@.#$!%*?&])[A-Za-z\d@.#$!%*?&]{8,64}$/;

export const ROLE = {
  OWNER: "owner",
  ADMIN: "admin",
  MEMBER: "member",
  VIEWER: "viewer",
};

export const ROLE_RANK = {
  viewer: 1,
  member: 2,
  admin: 3,
  owner: 4,
};

export const ROLES = {
  ALL: [ROLE.OWNER, ROLE.ADMIN, ROLE.MEMBER, ROLE.VIEWER],
  WRITERS: [ROLE.OWNER, ROLE.ADMIN, ROLE.MEMBER],
  MANAGERS: [ROLE.OWNER, ROLE.ADMIN],
  OWNER_ONLY: [ROLE.OWNER],
};

export const INVITE_ROLES = [ROLE.ADMIN, ROLE.MEMBER, ROLE.VIEWER];

export const MONITOR_STATUS = {
  UNKNOWN: "unknown",
  UP: "up",
  DOWN: "down",
};

export const INCIDENT_STATUS = {
  OPEN: "open",
  INVESTIGATING: "investigating",
  RESOLVED: "resolved",
};

export const RESOLUTION_TYPE = {
  AUTO: "auto",
  MANUAL: "manual",
};

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"];
export const METHODS_WITH_BODY = ["POST", "PUT", "PATCH", "DELETE"];

export const CHECK_INTERVALS = [60, 120, 300, 600, 900, 1800, 3600];

export const MONITOR_LIMITS = {
  MIN_TIMEOUT_MS: 1000,
  MAX_TIMEOUT_MS: 30000,
  DEFAULT_TIMEOUT_MS: 10000,
  MAX_URL_LENGTH: 2048,
  MAX_HEADERS: 20,
  MAX_BODY_LENGTH: 10000,
  CONFIRM_RECHECK_SECONDS: 30,
  MIN_CHECK_GAP_SECONDS: 10,
  EXPECTED_CONTENT_READ_LIMIT: 262144,
};

export const TRIGGER = {
  SCHEDULED: "scheduled",
  MANUAL: "manual",
};

export const ERROR_CODE = {
  TIMEOUT: "TIMEOUT",
  DNS_ERROR: "DNS_ERROR",
  CONNECTION_ERROR: "CONNECTION_ERROR",
  TLS_ERROR: "TLS_ERROR",
  STATUS_MISMATCH: "STATUS_MISMATCH",
  CONTENT_MISMATCH: "CONTENT_MISMATCH",
  BLOCKED_DESTINATION: "BLOCKED_DESTINATION",
  TOO_MANY_REDIRECTS: "TOO_MANY_REDIRECTS",
  RESPONSE_TOO_LARGE: "RESPONSE_TOO_LARGE",
  REQUEST_FAILED: "REQUEST_FAILED",
};

export const NOTIFICATION_EVENT = {
  MONITOR_DOWN: "monitor_down",
  MONITOR_RECOVERED: "monitor_recovered",
  INCIDENT_RESOLVED: "incident_resolved",
};

export const NOTIFICATION_STATUS = {
  PENDING: "pending",
  SENT: "sent",
  FAILED: "failed",
};

export const NOTIFICATION_CHANNEL = {
  EMAIL: "email",
};

export const QUEUE = {
  CHECKS: "monitor-checks",
  NOTIFICATIONS: "notifications",
  MAINTENANCE: "maintenance",
  SCHEDULER: "scheduler",
};

export const PERIODS = {
  "24h": { hours: 24, bucket: "5 minutes" },
  "7d": { hours: 24 * 7, bucket: "1 hour" },
  "30d": { hours: 24 * 30, bucket: "1 hour" },
  "90d": { hours: 24 * 90, bucket: "1 day" },
};

export const ORG_DEFAULTS = {
  FAILURE_THRESHOLD: 3,
  RECOVERY_THRESHOLD: 2,
  RETENTION_DAYS: 90,
};

export const TOKEN = {
  RESET_MINUTES: 30,
  INVITATION_DAYS: 7,
  REFRESH_COOKIE: "refreshToken",
  CSRF_COOKIE: "csrfToken",
  CSRF_HEADER: "x-csrf-token",
  REFRESH_COOKIE_PATH: "/api/v1/auth",
};

export const ORG_HEADER = "x-organization-id";
