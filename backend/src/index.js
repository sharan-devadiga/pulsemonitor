import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { connectDatabase, closeDatabase } from "./helper/database.js";
import { closeRedis } from "./helper/redis.js";
import { logger } from "./helper/logger.js";

const start = async () => {
  await connectDatabase();
  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info(`API listening on port ${env.port}`);
  });

  const shutdown = (signal) => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      await closeDatabase();
      await closeRedis();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
};

start().catch((error) => {
  logger.error({ err: error }, "Failed to start API");
  process.exit(1);
});
