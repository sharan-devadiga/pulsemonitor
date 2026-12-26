import { Op } from "sequelize";
import { RESPONSE } from "../../config/global.js";
import { paginated, send } from "../../helper/responseHelper.js";
import { scoped } from "../../helper/tenant.js";
import { Monitor, MonitorHeader } from "../../model/index.js";
import { formatMonitor } from "./apiHelper.js";

const escapeLike = (value) => value.replace(/[\\%_]/g, "\\$&");

export const listMonitors = async (req, res) => {
  const { search, status, paused, page, limit } = req.validated.query;
  const where = scoped(req.org.id);

  if (status) where.status = status;
  if (paused !== undefined) where.isPaused = paused;
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    where[Op.or] = [{ name: { [Op.iLike]: pattern } }, { url: { [Op.iLike]: pattern } }];
  }

  const { rows, count } = await Monitor.findAndCountAll({
    where,
    include: [MonitorHeader],
    distinct: true,
    order: [["createdAt", "DESC"], ["id", "ASC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return send(res, RESPONSE.SUCCESS, paginated(rows.map(formatMonitor), count, page, limit));
};
