import { Worker } from "bullmq";
import { env } from "../config/env.js";
import { QUEUE } from "../config/constants.js";
import { createRedis } from "../helper/redis.js";
import { logger } from "../helper/logger.js";
import {
  DELIVERY_RESULT,
  processNotification,
  recoverPendingNotifications,
} from "../services/notificationDelivery.js";

export const RECOVERY_JOB = "recover-pending";

export const handleNotificationJob = async (job) => {
  if (job.name === RECOVERY_JOB) {
    return { requeued: await recoverPendingNotifications() };
  }

  const maxAttempts = job.opts.attempts || 1;
  const finalAttempt = job.attemptsMade + 1 >= maxAttempts;
  const outcome = await processNotification(job.data.logId, { finalAttempt });

  if (outcome.result === DELIVERY_RESULT.FAILED && outcome.error) {
    throw outcome.error;
  }
  return { result: outcome.result };
};

export const createNotificationWorker = () => {
  const worker = new Worker(QUEUE.NOTIFICATIONS, handleNotificationJob, {
    connection: createRedis(),
    prefix: `${env.redisPrefix}:bull`,
    concurrency: env.notificationConcurrency,
  });

  worker.on("failed", (job, error) => {
    logger.warn(
      { jobId: job?.id, attemptsMade: job?.attemptsMade, err: error.message },
      "Notification job failed",
    );
  });
  worker.on("error", (error) => {
    logger.error({ err: error }, "Notification worker error");
  });

  return worker;
};
