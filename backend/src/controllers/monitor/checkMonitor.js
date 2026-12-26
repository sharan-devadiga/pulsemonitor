import { TRIGGER } from "../../config/constants.js";
import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { buildCheckInput, runCheck } from "../../services/checkService.js";
import { recordCheckResult } from "../../services/incidentService.js";
import { findMonitor } from "../../services/monitorService.js";
import { formatResult } from "./apiHelper.js";

export const checkMonitor = async (req, res) => {
  const monitor = await findMonitor(req.org.id, req.validated.params.id, { withHeaders: true });
  const result = await runCheck(buildCheckInput(monitor));
  const saved = await recordCheckResult({ monitorId: monitor.id, result, trigger: TRIGGER.MANUAL });

  return send(res, RESPONSE.SUCCESS, { result: formatResult(saved.result) });
};
