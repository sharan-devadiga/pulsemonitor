import { RESPONSE } from "../../config/global.js";
import { send, paginated } from "../../helper/responseHelper.js";
import { NotificationLog } from "../../model/index.js";
import { scoped } from "../../helper/tenant.js";
import { formatLog } from "./apiHelper.js";

export const listLogs = async (req, res) => {
  const { status, eventType, page, limit } = req.validated.query;

  const where = scoped(req.org.id);
  if (status) where.status = status;
  if (eventType) where.eventType = eventType;

  const { rows, count } = await NotificationLog.findAndCountAll({
    where,
    order: [["createdAt", "DESC"], ["id", "ASC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return send(res, RESPONSE.SUCCESS, paginated(rows.map(formatLog), count, page, limit));
};
