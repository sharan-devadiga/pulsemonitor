import { connectDatabase, closeDatabase } from "./helper/database.js";
import { closeRedis } from "./helper/redis.js";
import { closeQueues, notificationQueue } from "./queues/index.js";
import { logger } from "./helper/logger.js";
import { createNotificationWorker, RECOVERY_JOB } from "./workers/notificationProcessor.js";

const RECOVERY_EVERY_MS = 60_000;

const start = async () => {
  await connectDatabase();

  await notificationQueue().upsertJobScheduler(
    "pending-recovery",
    { every: RECOVERY_EVERY_MS },
    { name: RECOVERY_JOB, opts: { removeOnComplete: 10, removeOnFail: 10 } },
  );

  const worker = createNotificationWorker();
  logger.info("Notification worker started");

  let stopping = false;
  const shutdown = async (signal) => {
    if (stopping) return;
    stopping = true;
    logger.info(`${signal} received, stopping notification worker`);
    const force = setTimeout(() => process.exit(1), 15000);
    force.unref();
    await worker.close();
    await closeQueues();
    await closeRedis();
    await closeDatabase();
    process.exit(0);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
};

start().catch((error) => {
  logger.error({ err: error }, "Failed to start notification worker");
  process.exit(1);
});
