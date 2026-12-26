import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { getMonitorAnalytics } from "../../services/analyticsService.js";
import { resolveRange } from "./apiHelper.js";

export const getMonitorAnalyticsController = async (req, res) => {
  const range = resolveRange(req.validated.query);
  const data = await getMonitorAnalytics(
    req.org.id,
    req.validated.params.id,
    range,
  );
  return send(res, RESPONSE.SUCCESS, data);
};
