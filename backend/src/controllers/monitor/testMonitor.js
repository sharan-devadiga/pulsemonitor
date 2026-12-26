import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { runCheck } from "../../services/checkService.js";
import { formatCheck } from "./apiHelper.js";

export const testMonitor = async (req, res) => {
  const result = await runCheck(req.validated.body);
  return send(res, RESPONSE.SUCCESS, { result: formatCheck(result) });
};
