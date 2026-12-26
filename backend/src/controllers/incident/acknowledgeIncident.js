import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { Incident, Monitor } from "../../model/index.js";
import { recordAudit } from "../../services/auditService.js";
import { acknowledgeIncident as acknowledge } from "../../services/incidentService.js";
import { formatIncident, loadPeople } from "./apiHelper.js";

export const acknowledgeIncident = async (req, res) => {
  const { id } = req.validated.params;
  await acknowledge({ organizationId: req.org.id, id, userId: req.user.id });
  await recordAudit({ organizationId: req.org.id, userId: req.user.id, action: "incident.acknowledge", entityType: "incident", entityId: id, ipAddress: req.ip });

  const incident = await Incident.findByPk(id, { include: [{ model: Monitor, attributes: ["id", "name", "url"] }] });
  return send(res, RESPONSE.SUCCESS, { incident: formatIncident(incident, await loadPeople([incident])) });
};
