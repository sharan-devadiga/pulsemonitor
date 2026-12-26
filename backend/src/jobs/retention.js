import { sequelize } from "../helper/database.js";

const BATCH_SIZE = 5000;

const deleteInBatches = async (sql) => {
  let total = 0;
  for (;;) {
    const [, meta] = await sequelize.query(sql, { replacements: { batch: BATCH_SIZE } });
    total += meta.rowCount;
    if (meta.rowCount < BATCH_SIZE) return total;
  }
};

export const purgeOldResults = () =>
  deleteInBatches(`
    DELETE FROM monitoring_results
    WHERE id IN (
      SELECT r.id FROM monitoring_results r
      JOIN organizations o ON o.id = r.organization_id
      WHERE r.checked_at < NOW() - make_interval(days => o.retention_days)
      LIMIT :batch
    )
  `);

export const purgeExpiredTokens = async () => {
  const refresh = await deleteInBatches(`
    DELETE FROM refresh_tokens
    WHERE id IN (SELECT id FROM refresh_tokens WHERE expires_at < NOW() - INTERVAL '7 days' LIMIT :batch)
  `);
  const reset = await deleteInBatches(`
    DELETE FROM password_reset_tokens
    WHERE id IN (SELECT id FROM password_reset_tokens WHERE expires_at < NOW() - INTERVAL '7 days' LIMIT :batch)
  `);
  return refresh + reset;
};

export const runMaintenance = async () => ({
  results: await purgeOldResults(),
  tokens: await purgeExpiredTokens(),
});
