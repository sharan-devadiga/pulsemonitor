import IORedis from "ioredis";
import { env } from "../config/env.js";

export const createRedis = () =>
  new IORedis({
    host: env.redisHost,
    port: env.redisPort,
    password: env.redisPassword || undefined,
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });

let shared = null;

export const getRedis = () => {
  if (!shared) shared = createRedis();
  return shared;
};

export const closeRedis = async () => {
  if (shared) {
    await shared.quit();
    shared = null;
  }
};
