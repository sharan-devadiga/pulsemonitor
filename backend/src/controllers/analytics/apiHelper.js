import { PERIODS } from "../../config/constants.js";

const DEFAULT_PERIOD = "7d";
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export const resolveRange = ({ period, from, to } = {}) => {
  if (from && to) {
    const span = to - from;
    let bucket = "1 day";
    if (span <= 2 * DAY_MS) bucket = "5 minutes";
    else if (span <= 31 * DAY_MS) bucket = "1 hour";
    return { from, to, bucket };
  }

  const selected = PERIODS[period || DEFAULT_PERIOD];
  const end = new Date();
  return {
    from: new Date(end.getTime() - selected.hours * HOUR_MS),
    to: end,
    bucket: selected.bucket,
  };
};

export const toPercentage = (successful, total) =>
  total > 0 ? Math.round((successful / total) * 10000) / 100 : null;

export const toMilliseconds = (value) =>
  value === null || value === undefined ? null : Math.round(Number(value));

export const formatPeriod = ({ from, to }) => ({
  from: from.toISOString(),
  to: to.toISOString(),
});

export const formatIncident = (row) => ({
  id: row.id,
  monitorId: row.monitor_id,
  monitorName: row.monitor_name,
  monitorUrl: row.monitor_url,
  status: row.status,
  title: row.title,
  startedAt: new Date(row.started_at).toISOString(),
  resolvedAt: row.resolved_at ? new Date(row.resolved_at).toISOString() : null,
  durationSeconds: Math.max(0, Math.round(Number(row.duration_seconds))),
  resolutionType: row.resolution_type,
  resolutionNote: row.resolution_note,
  lastErrorCode: row.last_error_code,
  failedChecks: row.failed_checks,
  acknowledgedBy: row.acknowledged_by ? { id: row.acknowledged_by, name: row.acknowledged_by_name } : null,
  resolvedBy: row.resolved_by ? { id: row.resolved_by, name: row.resolved_by_name } : null,
});
