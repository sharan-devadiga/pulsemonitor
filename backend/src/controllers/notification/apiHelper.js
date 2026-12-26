export const DEFAULT_PREFERENCES = Object.freeze({
  emailEnabled: true,
  onDown: true,
  onRecovery: true,
  onIncidentCreated: true,
  onIncidentResolved: true,
});

export const formatPreferences = (row) => ({
  emailEnabled: row.emailEnabled,
  onDown: row.onDown,
  onRecovery: row.onRecovery,
  onIncidentCreated: row.onIncidentCreated,
  onIncidentResolved: row.onIncidentResolved,
});

export const formatLog = (row) => ({
  id: row.id,
  eventType: row.eventType,
  recipient: row.recipient,
  status: row.status,
  attempts: row.attempts,
  lastError: row.lastError,
  monitorId: row.monitorId,
  incidentId: row.incidentId,
  createdAt: row.createdAt,
  sentAt: row.sentAt,
});
