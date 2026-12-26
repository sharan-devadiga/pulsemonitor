import { Queue } from "bullmq";
import { env } from "../config/env.js";
import { QUEUE } from "../config/constants.js";
import { createRedis } from "../helper/redis.js";

const queues = new Map();

export const getQueue = (name) => {
  if (!queues.has(name)) {
    queues.set(
      name,
      new Queue(name, {
        connection: createRedis(),
        prefix: `${env.redisPrefix}:bull`,
        defaultJobOptions: { removeOnComplete: 1000, removeOnFail: 5000 },
      }),
    );
  }
  return queues.get(name);
};

export const checkQueue = () => getQueue(QUEUE.CHECKS);
export const notificationQueue = () => getQueue(QUEUE.NOTIFICATIONS);
export const maintenanceQueue = () => getQueue(QUEUE.MAINTENANCE);
export const schedulerQueue = () => getQueue(QUEUE.SCHEDULER);

export const closeQueues = async () => {
  await Promise.all([...queues.values()].map((queue) => queue.close()));
  queues.clear();
};
