import { Op } from "sequelize";
import { RESPONSE } from "../../config/global.js";
import { paginated, send } from "../../helper/responseHelper.js";
import { scoped } from "../../helper/tenant.js";
import { Incident, Monitor } from "../../model/index.js";
import { formatIncident, loadPeople } from "./apiHelper.js";

export const listIncidents = async (req, res) => {
  const { status, monitorId, from, to, page, limit } = req.validated.query;

  const where = scoped(req.org.id);
  if (status) where.status = status;
  if (monitorId) where.monitorId = monitorId;
  if (from || to) {
    where.startedAt = {};
    if (from) where.startedAt[Op.gte] = from;
    if (to) where.startedAt[Op.lt] = to;
  }

  const { rows, count } = await Incident.findAndCountAll({
    where,
    include: [{ model: Monitor, attributes: ["id", "name", "url"] }],
    order: [["startedAt", "DESC"], ["id", "ASC"]],
    limit,
    offset: (page - 1) * limit,
  });

  const people = await loadPeople(rows);
  return send(res, RESPONSE.SUCCESS, paginated(rows.map((row) => formatIncident(row, people)), count, page, limit));
};
