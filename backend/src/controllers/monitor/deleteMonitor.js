import { RESPONSE } from "../../config/global.js";
import { sequelize } from "../../helper/database.js";
import { send } from "../../helper/responseHelper.js";
import { recordAudit } from "../../services/auditService.js";
import { findMonitor } from "../../services/monitorService.js";

export const deleteMonitor = async (req, res) => {
  await sequelize.transaction(async (transaction) => {
    const monitor = await findMonitor(req.org.id, req.validated.params.id, { transaction });
    await monitor.destroy({ transaction });
    await recordAudit(
      { organizationId: req.org.id, userId: req.user.id, action: "monitor.delete", entityType: "monitor", entityId: monitor.id, metadata: { name: monitor.name }, ipAddress: req.ip },
      transaction,
    );
  });

  return send(res, RESPONSE.SUCCESS);
};
