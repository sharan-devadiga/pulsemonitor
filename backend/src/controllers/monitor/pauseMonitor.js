import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { findMonitor } from "../../services/monitorService.js";
import { formatMonitor } from "./apiHelper.js";

export const pauseMonitor = async (req, res) => {
  const monitor = await findMonitor(req.org.id, req.validated.params.id, { withHeaders: true });

  monitor.isPaused = true;
  monitor.claimedAt = null;
  monitor.claimToken = null;
  monitor.claimExpiresAt = null;
  await monitor.save();

  return send(res, RESPONSE.SUCCESS, { monitor: formatMonitor(monitor) });
};
