import { QueryTypes } from "sequelize";
import { sequelize } from "../helper/database.js";
import { NOTIFICATION_EVENT } from "../config/constants.js";
import { notificationQueue } from "../queues/index.js";

const preferenceColumn = {
  [NOTIFICATION_EVENT.MONITOR_DOWN]: "(COALESCE(p.on_down, TRUE) OR COALESCE(p.on_incident_created, TRUE))",
  [NOTIFICATION_EVENT.MONITOR_RECOVERED]: "(COALESCE(p.on_recovery, TRUE) OR COALESCE(p.on_incident_resolved, TRUE))",
  [NOTIFICATION_EVENT.INCIDENT_RESOLVED]: "COALESCE(p.on_incident_resolved, TRUE)",
};

export const createAlertLogs = async (
  { eventType, organizationId, monitorId, incidentId },
  transaction,
) => {
  const condition = preferenceColumn[eventType];
  if (!condition) throw new Error(`Unknown notification event: ${eventType}`);

  const rows = await sequelize.query(
    `
    INSERT INTO notification_logs
      (id, organization_id, user_id, monitor_id, incident_id, event_type, channel, recipient, dedupe_key, status, attempts, created_at, updated_at)
    SELECT gen_random_uuid(), m.organization_id, u.id, :monitorId, :incidentId, :eventType, 'email', u.email,
           :eventType || ':' || :incidentId || ':' || u.id::text, 'pending', 0, NOW(), NOW()
    FROM organization_members m
    JOIN users u ON u.id = m.user_id AND u.is_active = TRUE
    LEFT JOIN notification_preferences p
      ON p.user_id = m.user_id AND p.organization_id = m.organization_id
    WHERE m.organization_id = :organizationId
      AND COALESCE(p.email_enabled, TRUE) = TRUE
      AND ${condition}
    ON CONFLICT (dedupe_key) DO NOTHING
    RETURNING id
    `,
    {
      replacements: { eventType, organizationId, monitorId, incidentId },
      type: QueryTypes.SELECT,
      transaction,
    },
  );

  return rows.map((row) => row.id);
};

export const enqueueNotifications = async (logIds) => {
  if (!logIds.length) return;
  await notificationQueue().addBulk(
    logIds.map((logId) => ({
      name: "send-email",
      data: { logId },
      opts: {
        jobId: `notify-${logId}`,
        attempts: 5,
        backoff: { type: "exponential", delay: 30000 },
      },
    })),
  );
};
