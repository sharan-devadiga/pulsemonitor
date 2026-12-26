export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"];
export const METHODS_WITH_BODY = ["POST", "PUT", "PATCH", "DELETE"];

export const INTERVALS = [
  { value: 60, label: "1 minute" },
  { value: 120, label: "2 minutes" },
  { value: 300, label: "5 minutes" },
  { value: 600, label: "10 minutes" },
  { value: 900, label: "15 minutes" },
  { value: 1800, label: "30 minutes" },
  { value: 3600, label: "1 hour" },
];

export const PERIODS = [
  { value: "24h", label: "24 hours" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
];

export const ERROR_LABELS = {
  TIMEOUT: "Request timed out",
  DNS_ERROR: "Host name could not be resolved",
  CONNECTION_ERROR: "Connection failed",
  TLS_ERROR: "TLS handshake failed",
  STATUS_MISMATCH: "Unexpected status code",
  CONTENT_MISMATCH: "Expected content not found",
  BLOCKED_DESTINATION: "Destination is not allowed",
  TOO_MANY_REDIRECTS: "Too many redirects",
  RESPONSE_TOO_LARGE: "Response body too large",
  REQUEST_FAILED: "Request failed",
};

export const errorLabel = (code) => (code ? ERROR_LABELS[code] || code : "");
