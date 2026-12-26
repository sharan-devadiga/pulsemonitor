import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { findMonitor, findOpenIncidentFor } from "../../services/monitorService.js";
import { formatMonitor } from "./apiHelper.js";

export const getMonitor = async (req, res) => {
  const monitor = await findMonitor(req.org.id, req.validated.params.id, { withHeaders: true });
  const openIncident = await findOpenIncidentFor(monitor.id);

  return send(res, RESPONSE.SUCCESS, {
    monitor: formatMonitor(monitor),
    openIncident: openIncident
      ? { id: openIncident.id, status: openIncident.status, title: openIncident.title, startedAt: openIncident.startedAt }
      : null,
  });
};
