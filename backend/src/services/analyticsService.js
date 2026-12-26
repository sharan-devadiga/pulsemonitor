import { QueryTypes } from "sequelize";
import { sequelize } from "../helper/database.js";
import { scoped } from "../helper/tenant.js";
import { AppError } from "../helper/appError.js";
import { RESPONSE } from "../config/global.js";
import { Monitor } from "../model/index.js";
import {
  formatIncident,
  formatPeriod,
  toMilliseconds,
  toPercentage,
} from "../controllers/analytics/apiHelper.js";

const select = (sql, replacements) =>
  sequelize.query(sql, { replacements, type: QueryTypes.SELECT });

const summaryColumns = `
  COUNT(*)::int AS total,
  COUNT(*) FILTER (WHERE is_success)::int AS successful,
  COUNT(*) FILTER (WHERE NOT is_success)::int AS failed,
  AVG(response_time_ms) FILTER (WHERE is_success) AS average_ms
`;

export const getMonitorAnalytics = async (organizationId, monitorId, range) => {
  const monitor = await Monitor.findOne({
    where: scoped(organizationId, { id: monitorId }),
    attributes: ["id"],
  });
  if (!monitor) throw new AppError(RESPONSE.NOT_FOUND, "Monitor");

  const replacements = {
    organizationId,
    monitorId,
    from: range.from,
    to: range.to,
    bucket: range.bucket,
  };

  const filter = `
    FROM monitoring_results
    WHERE monitor_id = :monitorId
      AND organization_id = :organizationId
      AND trigger = 'scheduled'
      AND checked_at >= :from
      AND checked_at <= :to
  `;

  const [[summary], series] = await Promise.all([
    select(
      `SELECT ${summaryColumns},
              MIN(response_time_ms) FILTER (WHERE is_success) AS min_ms,
              MAX(response_time_ms) FILTER (WHERE is_success) AS max_ms
       ${filter}`,
      replacements,
    ),
    select(
      `SELECT date_bin(CAST(:bucket AS interval), checked_at, TIMESTAMPTZ '2000-01-01 00:00:00+00') AS bucket,
              ${summaryColumns}
       ${filter}
       GROUP BY 1
       ORDER BY 1`,
      replacements,
    ),
  ]);

  return {
    period: formatPeriod(range),
    totalChecks: summary.total,
    successfulChecks: summary.successful,
    failedChecks: summary.failed,
    uptimePercentage: toPercentage(summary.successful, summary.total),
    averageResponseTimeMs: toMilliseconds(summary.average_ms),
    minResponseTimeMs: toMilliseconds(summary.min_ms),
    maxResponseTimeMs: toMilliseconds(summary.max_ms),
    series: series.map((row) => ({
      bucket: new Date(row.bucket).toISOString(),
      totalChecks: row.total,
      successfulChecks: row.successful,
      uptimePercentage: toPercentage(row.successful, row.total),
      averageResponseTimeMs: toMilliseconds(row.average_ms),
    })),
  };
};

export const getDashboard = async (organizationId, range) => {
  const replacements = { organizationId, from: range.from, to: range.to };

  const [[monitors], [openIncidents], [checks], slowest, recent] = await Promise.all([
    select(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE is_paused)::int AS paused,
              COUNT(*) FILTER (WHERE NOT is_paused AND status = 'up')::int AS up,
              COUNT(*) FILTER (WHERE NOT is_paused AND status = 'down')::int AS down,
              COUNT(*) FILTER (WHERE NOT is_paused AND status = 'unknown')::int AS unknown
       FROM monitors
       WHERE organization_id = :organizationId`,
      replacements,
    ),
    select(
      `SELECT COUNT(*)::int AS total
       FROM incidents
       WHERE organization_id = :organizationId AND status <> 'resolved'`,
      replacements,
    ),
    select(
      `SELECT ${summaryColumns}
       FROM monitoring_results
       WHERE organization_id = :organizationId
         AND trigger = 'scheduled'
         AND checked_at >= :from
         AND checked_at <= :to`,
      replacements,
    ),
    select(
      `SELECT r.monitor_id, m.name, AVG(r.response_time_ms) AS average_ms
       FROM monitoring_results r
       JOIN monitors m ON m.id = r.monitor_id
       WHERE r.organization_id = :organizationId
         AND r.trigger = 'scheduled'
         AND r.is_success
         AND r.response_time_ms IS NOT NULL
         AND r.checked_at >= :from
         AND r.checked_at <= :to
       GROUP BY r.monitor_id, m.name
       ORDER BY average_ms DESC
       LIMIT 5`,
      replacements,
    ),
    select(
      `SELECT i.id, i.monitor_id, m.name AS monitor_name, m.url AS monitor_url, i.status, i.title,
              i.started_at, i.resolved_at, i.resolution_type, i.resolution_note,
              i.last_error_code, i.failed_checks,
              EXTRACT(EPOCH FROM (COALESCE(i.resolved_at, NOW()) - i.started_at)) AS duration_seconds,
              i.acknowledged_by, ua.name AS acknowledged_by_name,
              i.resolved_by, ur.name AS resolved_by_name
       FROM incidents i
       JOIN monitors m ON m.id = i.monitor_id
       LEFT JOIN users ua ON ua.id = i.acknowledged_by
       LEFT JOIN users ur ON ur.id = i.resolved_by
       WHERE i.organization_id = :organizationId
       ORDER BY i.started_at DESC
       LIMIT 5`,
      replacements,
    ),
  ]);

  return {
    period: formatPeriod(range),
    monitors,
    openIncidents: openIncidents.total,
    checks: {
      total: checks.total,
      successful: checks.successful,
      failed: checks.failed,
    },
    uptimePercentage: toPercentage(checks.successful, checks.total),
    averageResponseTimeMs: toMilliseconds(checks.average_ms),
    recentIncidents: recent.map(formatIncident),
    slowestMonitors: slowest.map((row) => ({
      monitorId: row.monitor_id,
      name: row.name,
      averageResponseTimeMs: toMilliseconds(row.average_ms),
    })),
  };
};
