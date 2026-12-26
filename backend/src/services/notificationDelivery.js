import { Op } from "sequelize";
import { sequelize } from "../helper/database.js";
import { env } from "../config/env.js";
import { NOTIFICATION_STATUS } from "../config/constants.js";
import { Incident, Monitor, NotificationLog } from "../model/index.js";
import { buildAlertEmail } from "../notifications/templates/alertEmail.js";
import { sendEmail } from "../notifications/channels/email.js";
import { notificationQueue } from "../queues/index.js";
import { enqueueNotifications } from "./notificationService.js";

const PENDING_RECOVERY_AGE_MS = 2 * 60 * 1000;
const RECOVERY_BATCH = 500;
const MAX_ERROR_LENGTH = 255;

export const DELIVERY_RESULT = {
  SENT: "sent",
  SKIPPED: "skipped",
  FAILED: "failed",
};

const safeErrorMessage = (error) => {
  const code = error?.code ? `${error.code}: ` : "";
  let message = String(error?.message || "Email delivery failed").split("\n")[0];
  for (const secret of [env.smtpPassword, env.smtpUser]) {
    if (secret) message = message.split(secret).join("[redacted]");
  }
  return `${code}${message}`.slice(0, MAX_ERROR_LENGTH);
};

export const processNotification = async (logId, { finalAttempt = false } = {}) => {
  const transaction = await sequelize.transaction();

  try {
    const log = await NotificationLog.findByPk(logId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!log || log.status !== NOTIFICATION_STATUS.PENDING) {
      await transaction.commit();
      return { result: DELIVERY_RESULT.SKIPPED };
    }

    const [incident, monitor] = await Promise.all([
      log.incidentId ? Incident.findByPk(log.incidentId, { transaction }) : null,
      log.monitorId ? Monitor.findByPk(log.monitorId, { attributes: ["id", "name", "url"], transaction }) : null,
    ]);

    if (!incident || !monitor) {
      await log.update(
        { status: NOTIFICATION_STATUS.FAILED, lastError: "Related monitor or incident no longer exists" },
        { transaction },
      );
      await transaction.commit();
      return { result: DELIVERY_RESULT.FAILED };
    }

    const email = buildAlertEmail({ eventType: log.eventType, monitor, incident });

    try {
      await sendEmail({ to: log.recipient, ...email });
    } catch (error) {
      await log.update(
        {
          attempts: log.attempts + 1,
          lastError: safeErrorMessage(error),
          status: finalAttempt ? NOTIFICATION_STATUS.FAILED : NOTIFICATION_STATUS.PENDING,
        },
        { transaction },
      );
      await transaction.commit();
      return { result: DELIVERY_RESULT.FAILED, error };
    }

    await log.update(
      {
        attempts: log.attempts + 1,
        status: NOTIFICATION_STATUS.SENT,
        sentAt: new Date(),
        lastError: null,
      },
      { transaction },
    );
    await transaction.commit();
    return { result: DELIVERY_RESULT.SENT };
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

export const recoverPendingNotifications = async () => {
  const cutoff = new Date(Date.now() - PENDING_RECOVERY_AGE_MS);
  const logs = await NotificationLog.findAll({
    where: { status: NOTIFICATION_STATUS.PENDING, createdAt: { [Op.lt]: cutoff } },
    attributes: ["id"],
    order: [["createdAt", "ASC"]],
    limit: RECOVERY_BATCH,
  });

  const queue = notificationQueue();
  const toEnqueue = [];

  for (const log of logs) {
    const job = await queue.getJob(`notify-${log.id}`);
    if (job) {
      const state = await job.getState();
      if (state !== "completed" && state !== "failed") continue;
      await job.remove();
    }
    toEnqueue.push(log.id);
  }

  await enqueueNotifications(toEnqueue);
  return toEnqueue.length;
};
