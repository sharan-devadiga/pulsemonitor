import { RESPONSE } from "../../config/global.js";
import { sequelize } from "../../helper/database.js";
import { send } from "../../helper/responseHelper.js";
import { Monitor } from "../../model/index.js";
import { recordAudit } from "../../services/auditService.js";
import { assertNameAvailable, assertTargetAllowed, findMonitor, replaceHeaders } from "../../services/monitorService.js";
import { formatMonitor } from "./apiHelper.js";

export const createMonitor = async (req, res) => {
  const { headers, ...fields } = req.validated.body;

  await assertTargetAllowed(fields.url);
  await assertNameAvailable(req.org.id, fields.name);

  const monitor = await sequelize.transaction(async (transaction) => {
    const created = await Monitor.create(
      { ...fields, organizationId: req.org.id, createdBy: req.user.id, nextCheckAt: new Date() },
      { transaction },
    );
    await replaceHeaders(created.id, headers, transaction);
    await recordAudit(
      { organizationId: req.org.id, userId: req.user.id, action: "monitor.create", entityType: "monitor", entityId: created.id, ipAddress: req.ip },
      transaction,
    );
    return created;
  });

  const full = await findMonitor(req.org.id, monitor.id, { withHeaders: true });
  return send(res, RESPONSE.CREATED, { monitor: formatMonitor(full) });
};
