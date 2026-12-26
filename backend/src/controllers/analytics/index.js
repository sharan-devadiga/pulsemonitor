import { Router } from "express";
import { ROLES } from "../../config/constants.js";
import { authenticate } from "../../middlewares/authenticate.js";
import { orgContext } from "../../middlewares/orgContext.js";
import { authorize } from "../../middlewares/authorize.js";
import { validate } from "../../middlewares/validate.js";
import { monitorIdParams, rangeQuery } from "../../validators/analyticsValidator.js";
import { getDashboardController } from "./getDashboard.js";
import { getMonitorAnalyticsController } from "./getMonitorAnalytics.js";

export const analyticsRouter = Router();

analyticsRouter.get(
  "/analytics/dashboard",
  authenticate,
  orgContext,
  authorize(ROLES.ALL),
  validate({ query: rangeQuery }),
  getDashboardController,
);

analyticsRouter.get(
  "/monitors/:id/analytics",
  authenticate,
  orgContext,
  authorize(ROLES.ALL),
  validate({ params: monitorIdParams, query: rangeQuery }),
  getMonitorAnalyticsController,
);
