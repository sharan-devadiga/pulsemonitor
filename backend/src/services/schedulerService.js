import { QueryTypes } from "sequelize";
import { env } from "../config/env.js";
import { sequelize } from "../helper/database.js";
import { checkQueue } from "../queues/index.js";

export const claimDueMonitors = async ({ limit = env.schedulerBatchSize, leaseSeconds = env.claimLeaseSeconds } = {}) =>
  sequelize.query(
    `
    UPDATE monitors
    SET claimed_at = NOW(),
        claim_token = gen_random_uuid()::text,
        claim_expires_at = NOW() + make_interval(secs => :leaseSeconds),
        updated_at = NOW()
    WHERE id IN (
      SELECT id FROM monitors
      WHERE is_paused = FALSE
        AND next_check_at <= NOW()
        AND (claim_expires_at IS NULL OR claim_expires_at < NOW())
      ORDER BY next_check_at
      LIMIT :limit
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id AS "monitorId", claim_token AS "claimToken"
    `,
    { replacements: { limit, leaseSeconds }, type: QueryTypes.SELECT },
  );

export const enqueueChecks = async (claims) => {
  if (!claims.length) return;
  await checkQueue().addBulk(
    claims.map(({ monitorId, claimToken }) => ({
      name: "check",
      data: { monitorId, claimToken },
      opts: { jobId: `check-${monitorId}-${claimToken}`, attempts: 1 },
    })),
  );
};

export const runSchedulerTick = async (options) => {
  const claims = await claimDueMonitors(options);
  await enqueueChecks(claims);
  return claims;
};
