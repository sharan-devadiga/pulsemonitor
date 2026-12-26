import { Worker } from "bullmq";
import { env } from "./config/env.js";
import { QUEUE } from "./config/constants.js";
import { connectDatabase, closeDatabase } from "./helper/database.js";
import { createRedis, closeRedis } from "./helper/redis.js";
import { logger } from "./helper/logger.js";
import { closeQueues, schedulerQueue } from "./queues/index.js";
import { runSchedulerTick } from "./services/schedulerService.js";

const start = async () => {
  await connectDatabase();

  await schedulerQueue().upsertJobScheduler(
    "scheduler-tick",
    { every: env.schedulerIntervalMs },
    { name: "tick", opts: { removeOnComplete: true, removeOnFail: 100 } },
  );

  const connection = createRedis();
  const worker = new Worker(
    QUEUE.SCHEDULER,
    async () => {
      const claims = await runSchedulerTick();
      if (claims.length) logger.info({ claimed: claims.length }, "Monitors queued");
    },
    { connection, prefix: `${env.redisPrefix}:bull`, concurrency: 1 },
  );

  worker.on("failed", (job, error) => logger.error({ err: error }, "Scheduler tick failed"));
  logger.info("Scheduler running");

  const shutdown = async (signal) => {
    logger.info(`${signal} received, shutting down scheduler`);
    await worker.close();
    await closeQueues();
    await connection.quit();
    await closeRedis();
    await closeDatabase();
    process.exit(0);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
};

start().catch((error) => {
  logger.error({ err: error }, "Failed to start scheduler");
  process.exit(1);
});
