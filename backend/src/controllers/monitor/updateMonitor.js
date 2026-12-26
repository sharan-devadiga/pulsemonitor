import { MONITOR_STATUS } from "../../config/constants.js";
import { RESPONSE } from "../../config/global.js";
import { sequelize } from "../../helper/database.js";
import { send } from "../../helper/responseHelper.js";
import { recordAudit } from "../../services/auditService.js";
import { assertNameAvailable, assertTargetAllowed, findMonitor, replaceHeaders } from "../../services/monitorService.js";
import { formatMonitor } from "./apiHelper.js";

export const updateMonitor = async (req, res) => {
  const { headers, ...fields } = req.validated.body;
  const { id } = req.validated.params;

  const current = await findMonitor(req.org.id, id);
  if (fields.url !== undefined) await assertTargetAllowed(fields.url);
  if (fields.name !== undefined) await assertNameAvailable(req.org.id, fields.name, id);

  const method = fields.method ?? current.method;
  const requestBody = fields.requestBody !== undefined ? fields.requestBody : current.requestBody;
  const expectedContent = fields.expectedContent !== undefined ? fields.expectedContent : current.expectedContent;

  if (requestBody && ["GET", "HEAD"].includes(method)) {
    return send(res, RESPONSE.VALIDATION_FAILED, {
      errors: [{ field: "requestBody", message: "is not allowed for this method" }],
    });
  }
  if (expectedContent && method === "HEAD") {
    return send(res, RESPONSE.VALIDATION_FAILED, {
      errors: [{ field: "expectedContent", message: "is not allowed for HEAD requests" }],
    });
  }

  const targetChanged =
    headers !== undefined ||
    (fields.url !== undefined && fields.url !== current.url) ||
    (fields.method !== undefined && fields.method !== current.method);

  await sequelize.transaction(async (transaction) => {
    const monitor = await findMonitor(req.org.id, id, { transaction });
    Object.assign(monitor, fields);

    if (targetChanged) {
      monitor.status = MONITOR_STATUS.UNKNOWN;
      monitor.consecutiveFailures = 0;
      monitor.consecutiveSuccesses = 0;
      monitor.lastStatusChangeAt = null;
      monitor.nextCheckAt = new Date();
    }
    if (fields.intervalSeconds !== undefined && !monitor.isPaused) {
      monitor.nextCheckAt = new Date(Math.min(monitor.nextCheckAt?.getTime() ?? Infinity, Date.now() + monitor.intervalSeconds * 1000));
    }

    await monitor.save({ transaction });
    if (headers !== undefined) await replaceHeaders(monitor.id, headers, transaction);
    await recordAudit(
      { organizationId: req.org.id, userId: req.user.id, action: "monitor.update", entityType: "monitor", entityId: monitor.id, ipAddress: req.ip },
      transaction,
    );
  });

  const full = await findMonitor(req.org.id, id, { withHeaders: true });
  return send(res, RESPONSE.SUCCESS, { monitor: formatMonitor(full) });
};
