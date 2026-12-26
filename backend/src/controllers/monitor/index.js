import { Router } from "express";
import { ROLES } from "../../config/constants.js";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { orgContext } from "../../middlewares/orgContext.js";
import { testCheckLimiter } from "../../middlewares/rateLimiter.js";
import { validate } from "../../middlewares/validate.js";
import {
  createMonitorBody,
  listMonitorsQuery,
  listResultsQuery,
  monitorIdParams,
  testMonitorBody,
  updateMonitorBody,
} from "../../validators/monitorValidator.js";
import { checkMonitor } from "./checkMonitor.js";
import { createMonitor } from "./createMonitor.js";
import { deleteMonitor } from "./deleteMonitor.js";
import { getMonitor } from "./getMonitor.js";
import { listMonitors } from "./listMonitors.js";
import { listResults } from "./listResults.js";
import { pauseMonitor } from "./pauseMonitor.js";
import { resumeMonitor } from "./resumeMonitor.js";
import { testMonitor } from "./testMonitor.js";
import { updateMonitor } from "./updateMonitor.js";

export const monitorRouter = Router();

monitorRouter.use(authenticate, orgContext);

monitorRouter.get("/", validate({ query: listMonitorsQuery }), listMonitors);
monitorRouter.post("/", authorize(ROLES.WRITERS), validate({ body: createMonitorBody }), createMonitor);
monitorRouter.post("/test", authorize(ROLES.WRITERS), testCheckLimiter, validate({ body: testMonitorBody }), testMonitor);

monitorRouter.get("/:id", validate({ params: monitorIdParams }), getMonitor);
monitorRouter.patch("/:id", authorize(ROLES.WRITERS), validate({ params: monitorIdParams, body: updateMonitorBody }), updateMonitor);
monitorRouter.delete("/:id", authorize(ROLES.MANAGERS), validate({ params: monitorIdParams }), deleteMonitor);
monitorRouter.post("/:id/pause", authorize(ROLES.WRITERS), validate({ params: monitorIdParams }), pauseMonitor);
monitorRouter.post("/:id/resume", authorize(ROLES.WRITERS), validate({ params: monitorIdParams }), resumeMonitor);
monitorRouter.post("/:id/check", authorize(ROLES.WRITERS), testCheckLimiter, validate({ params: monitorIdParams }), checkMonitor);
monitorRouter.get("/:id/results", validate({ params: monitorIdParams, query: listResultsQuery }), listResults);
