import { Monitor, MonitorHeader } from "../model/index.js";
import { runCheck, buildCheckInput } from "./checkService.js";
import { recordCheckResult } from "./incidentService.js";

export const processCheckJob = async ({ monitorId, claimToken }, overrides = {}) => {
  const monitor = await Monitor.findByPk(monitorId, { include: [MonitorHeader] });
  if (!monitor || monitor.isPaused || monitor.claimToken !== claimToken) {
    return { skipped: true };
  }

  const result = await runCheck(buildCheckInput(monitor), overrides);
  return recordCheckResult({ monitorId, claimToken, result });
};
