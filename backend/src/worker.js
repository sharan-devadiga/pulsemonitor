import { Worker } from "bullmq";
import { env } from "./config/env.js";
import { QUEUE } from "./config/constants.js";
import { connectDatabase, closeDatabase } from "./helper/database.js";
import { createRedis, closeRedis } from "./helper/redis.js";
import { logger } from "./helper/logger.js";
import { closeQueues, maintenanceQueue } from "./queues/index.js";
import { processCheckJob } from "./services/checkRunner.js";
import { runMaintenance } from "./jobs/retention.js";

const start = async () => {
  await connectDatabase();

  await maintenanceQueue().upsertJobScheduler(
    "daily-maintenance",
    { pattern: "0 3 * * *" },
    { name: "maintenance", opts: { removeOnComplete: true, removeOnFail: 20 } },
  );

  const prefix = `${env.redisPrefix}:bull`;
  const checkConnection = createRedis();
  const maintenanceConnection = createRedis();

  const checkWorker = new Worker(QUEUE.CHECKS, (job) => processCheckJob(job.data), {
    connection: checkConnection,
    prefix,
    concurrency: env.checkConcurrency,
  });

  const maintenanceWorker = new Worker(QUEUE.MAINTENANCE, () => runMaintenance(), {
    connection: maintenanceConnection,
    prefix,
    concurrency: 1,
  });

  checkWorker.on("failed", (job, error) => logger.error({ err: error, jobId: job?.id }, "Check job failed"));
  maintenanceWorker.on("completed", (job, result) => logger.info({ result }, "Maintenance finished"));
  maintenanceWorker.on("failed", (job, error) => logger.error({ err: error }, "Maintenance failed"));
  logger.info("Check worker running");

  const shutdown = async (signal) => {
    logger.info(`${signal} received, shutting down worker`);
    await checkWorker.close();
    await maintenanceWorker.close();
    await closeQueues();
    await checkConnection.quit();
    await maintenanceConnection.quit();
    await closeRedis();
    await closeDatabase();
    process.exit(0);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
};

start().catch((error) => {
  logger.error({ err: error }, "Failed to start worker");
  process.exit(1);
});
