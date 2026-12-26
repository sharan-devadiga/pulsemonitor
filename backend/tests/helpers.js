import { sequelize } from "../src/helper/database.js";
import { getRedis } from "../src/helper/redis.js";

const tables = [
  "audit_logs",
  "notification_logs",
  "notification_preferences",
  "password_reset_tokens",
  "refresh_tokens",
  "monitoring_results",
  "incidents",
  "monitor_headers",
  "monitors",
  "invitations",
  "organization_members",
  "organizations",
  "users",
];

export const resetDatabase = async () => {
  await sequelize.query(`TRUNCATE ${tables.join(", ")} RESTART IDENTITY CASCADE`);
};

export const resetRedis = async () => {
  await getRedis().flushdb();
};
