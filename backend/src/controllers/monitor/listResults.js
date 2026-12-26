import { Op } from "sequelize";
import { RESPONSE } from "../../config/global.js";
import { paginated, send } from "../../helper/responseHelper.js";
import { scoped } from "../../helper/tenant.js";
import { MonitoringResult } from "../../model/index.js";
import { findMonitor } from "../../services/monitorService.js";
import { formatResult } from "./apiHelper.js";

export const listResults = async (req, res) => {
  const { page, limit, from, to, success } = req.validated.query;
  const monitor = await findMonitor(req.org.id, req.validated.params.id);

  const where = scoped(req.org.id, { monitorId: monitor.id });
  if (success !== undefined) where.isSuccess = success;
  if (from || to) {
    where.checkedAt = {};
    if (from) where.checkedAt[Op.gte] = from;
    if (to) where.checkedAt[Op.lt] = to;
  }

  const { rows, count } = await MonitoringResult.findAndCountAll({
    where,
    order: [["checkedAt", "DESC"], ["id", "DESC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return send(res, RESPONSE.SUCCESS, paginated(rows.map(formatResult), count, page, limit));
};
