import "dotenv/config";
import { z } from "zod";

const toBool = (value) => String(value).toLowerCase() === "true";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(7000),
  PGHOST: z.string().min(1),
  PGPORT: z.coerce.number().int().default(5432),
  PGDATABASE: z.string().min(1),
  PGUSERNAME: z.string().min(1),
  PGPASSWORD: z.string().min(1),
  DB_POOL_MAX: z.coerce.number().int().default(10),
  REDIS_HOST: z.string().default("localhost"),
  REDIS_PORT: z.coerce.number().int().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_PREFIX: z.string().default("pulse"),
  JWT_ACCESS_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().default(7),
  HEADER_ENCRYPTION_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/),
  FRONTEND_URL: z.string().url(),
  TRUST_PROXY: z.string().default("false"),
  COOKIE_SECURE: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: z.string().default("false"),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().default("PulseMonitor <no-reply@pulsemonitor.local>"),
  MAIL_TRANSPORT: z.enum(["smtp", "json"]).default("smtp"),
  CHECK_CONCURRENCY: z.coerce.number().int().min(1).default(20),
  NOTIFICATION_CONCURRENCY: z.coerce.number().int().min(1).default(5),
  SCHEDULER_INTERVAL_MS: z.coerce.number().int().min(500).default(5000),
  SCHEDULER_BATCH_SIZE: z.coerce.number().int().min(1).default(200),
  CLAIM_LEASE_SECONDS: z.coerce.number().int().min(10).default(90),
  ALLOWED_PORTS: z.string().default("80,443,8080,8443"),
  MAX_REDIRECTS: z.coerce.number().int().min(0).max(10).default(3),
  RESPONSE_BODY_LIMIT_BYTES: z.coerce.number().int().default(262144),
  ALLOW_PRIVATE_TARGETS: z.string().default("false"),
  RATE_LIMIT_DISABLED: z.string().default("false"),
  LOG_LEVEL: z.string().default("info"),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  console.error(`Invalid environment configuration\n${details}`);
  process.exit(1);
}

const raw = parsed.data;
const isProduction = raw.NODE_ENV === "production";

if (isProduction && toBool(raw.ALLOW_PRIVATE_TARGETS)) {
  console.error("ALLOW_PRIVATE_TARGETS must not be enabled in production");
  process.exit(1);
}

export const env = Object.freeze({
  nodeEnv: raw.NODE_ENV,
  isProduction,
  isTest: raw.NODE_ENV === "test",
  port: raw.PORT,
  pgHost: raw.PGHOST,
  pgPort: raw.PGPORT,
  pgDatabase: raw.PGDATABASE,
  pgUsername: raw.PGUSERNAME,
  pgPassword: raw.PGPASSWORD,
  dbPoolMax: raw.DB_POOL_MAX,
  redisHost: raw.REDIS_HOST,
  redisPort: raw.REDIS_PORT,
  redisPassword: raw.REDIS_PASSWORD,
  redisPrefix: raw.REDIS_PREFIX,
  jwtAccessSecret: raw.JWT_ACCESS_SECRET,
  accessTokenTtl: raw.ACCESS_TOKEN_TTL,
  refreshTokenDays: raw.REFRESH_TOKEN_DAYS,
  headerEncryptionKey: Buffer.from(raw.HEADER_ENCRYPTION_KEY, "hex"),
  frontendUrl: raw.FRONTEND_URL.replace(/\/$/, ""),
  trustProxy: raw.TRUST_PROXY === "true" ? 1 : false,
  cookieSecure:
    raw.COOKIE_SECURE === undefined ? isProduction : toBool(raw.COOKIE_SECURE),
  smtpHost: raw.SMTP_HOST,
  smtpPort: raw.SMTP_PORT,
  smtpSecure: toBool(raw.SMTP_SECURE),
  smtpUser: raw.SMTP_USER,
  smtpPassword: raw.SMTP_PASSWORD,
  mailFrom: raw.MAIL_FROM,
  mailTransport: raw.MAIL_TRANSPORT,
  checkConcurrency: raw.CHECK_CONCURRENCY,
  notificationConcurrency: raw.NOTIFICATION_CONCURRENCY,
  schedulerIntervalMs: raw.SCHEDULER_INTERVAL_MS,
  schedulerBatchSize: raw.SCHEDULER_BATCH_SIZE,
  claimLeaseSeconds: raw.CLAIM_LEASE_SECONDS,
  allowedPorts: raw.ALLOWED_PORTS.split(",")
    .map((port) => Number(port.trim()))
    .filter(Boolean),
  maxRedirects: raw.MAX_REDIRECTS,
  responseBodyLimitBytes: raw.RESPONSE_BODY_LIMIT_BYTES,
  allowPrivateTargets: toBool(raw.ALLOW_PRIVATE_TARGETS),
  rateLimitDisabled: toBool(raw.RATE_LIMIT_DISABLED),
  logLevel: raw.LOG_LEVEL,
});
