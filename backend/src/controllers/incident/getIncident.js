import { RESPONSE } from "../../config/global.js";
import { AppError } from "../../helper/appError.js";
import { send } from "../../helper/responseHelper.js";
import { scoped } from "../../helper/tenant.js";
import { Incident, Monitor, MonitoringResult } from "../../model/index.js";
import { formatResult } from "../monitor/apiHelper.js";
import { buildTimeline, formatIncident, loadPeople } from "./apiHelper.js";

export const getIncident = async (req, res) => {
  const incident = await Incident.findOne({
    where: scoped(req.org.id, { id: req.validated.params.id }),
    include: [{ model: Monitor, attributes: ["id", "name", "url"] }],
  });
  if (!incident) throw new AppError(RESPONSE.NOT_FOUND, "Incident");

  const [people, failed] = await Promise.all([
    loadPeople([incident]),
    MonitoringResult.findAll({
      where: scoped(req.org.id, { incidentId: incident.id, isSuccess: false }),
      order: [["checkedAt", "DESC"], ["id", "DESC"]],
      limit: 50,
    }),
  ]);

  return send(res, RESPONSE.SUCCESS, {
    incident: formatIncident(incident, people),
    timeline: buildTimeline(incident, people),
    failedResults: failed.map(formatResult),
  });
};
