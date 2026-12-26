import { rateLimit } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { env } from "../config/env.js";
import { RESPONSE } from "../config/global.js";
import { getRedis } from "../helper/redis.js";
import { send } from "../helper/responseHelper.js";

const passThrough = (req, res, next) => next();

export const createLimiter = ({ name, windowMs, limit }) => {
  if (env.rateLimitDisabled) return passThrough;

  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    store: new RedisStore({
      prefix: `${env.redisPrefix}:rl:${name}:`,
      sendCommand: (...args) => getRedis().call(...args),
    }),
    handler: (req, res) => send(res, RESPONSE.TOO_MANY_REQUESTS),
  });
};

export const apiLimiter = createLimiter({ name: "api", windowMs: 60_000, limit: 300 });
export const authLimiter = createLimiter({ name: "auth", windowMs: 15 * 60_000, limit: 20 });
export const passwordLimiter = createLimiter({ name: "password", windowMs: 60 * 60_000, limit: 5 });
export const testCheckLimiter = createLimiter({ name: "test-check", windowMs: 60_000, limit: 10 });
