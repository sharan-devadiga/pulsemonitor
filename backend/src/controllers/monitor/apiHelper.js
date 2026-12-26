export const formatMonitor = (monitor) => ({
  id: monitor.id,
  name: monitor.name,
  url: monitor.url,
  method: monitor.method,
  requestBody: monitor.requestBody,
  intervalSeconds: monitor.intervalSeconds,
  timeoutMs: monitor.timeoutMs,
  expectedStatusCodes: monitor.expectedStatusCodes,
  expectedContent: monitor.expectedContent,
  headers: (monitor.MonitorHeaders || []).map((header) => ({ name: header.headerName })),
  isPaused: monitor.isPaused,
  status: monitor.status,
  consecutiveFailures: monitor.consecutiveFailures,
  lastCheckedAt: monitor.lastCheckedAt,
  lastStatusChangeAt: monitor.lastStatusChangeAt,
  nextCheckAt: monitor.nextCheckAt,
  createdAt: monitor.createdAt,
  updatedAt: monitor.updatedAt,
});

export const formatResult = (result) => ({
  id: Number(result.id),
  monitorId: result.monitorId,
  incidentId: result.incidentId,
  isSuccess: result.isSuccess,
  statusCode: result.statusCode,
  responseTimeMs: result.responseTimeMs,
  errorCode: result.errorCode,
  errorMessage: result.errorMessage,
  trigger: result.trigger,
  checkedAt: result.checkedAt,
});

export const formatCheck = (result) => ({
  isSuccess: result.isSuccess,
  statusCode: result.statusCode ?? null,
  responseTimeMs: result.responseTimeMs ?? null,
  errorCode: result.errorCode ?? null,
  errorMessage: result.errorMessage ?? null,
  checkedAt: result.checkedAt,
});
