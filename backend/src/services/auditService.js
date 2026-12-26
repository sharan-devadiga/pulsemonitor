import { AuditLog } from "../model/index.js";
import { logger } from "../helper/logger.js";

export const recordAudit = async (
  { organizationId = null, userId = null, action, entityType = null, entityId = null, metadata = null, ipAddress = null },
  transaction,
) => {
  try {
    await AuditLog.create(
      { organizationId, userId, action, entityType, entityId, metadata, ipAddress },
      { transaction },
    );
  } catch (error) {
    if (transaction) throw error;
    logger.error({ err: error, action }, "Failed to write audit log");
  }
};
