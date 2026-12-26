import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { getDashboard } from "../../services/analyticsService.js";
import { resolveRange } from "./apiHelper.js";

export const getDashboardController = async (req, res) => {
  const range = resolveRange(req.validated.query);
  const data = await getDashboard(req.org.id, range);
  return send(res, RESPONSE.SUCCESS, data);
};
