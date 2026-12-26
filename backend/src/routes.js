import { Router } from "express";
import { sequelize } from "./helper/database.js";
import { getRedis } from "./helper/redis.js";
import { RESPONSE } from "./config/global.js";
import { send } from "./helper/responseHelper.js";
import { authRouter } from "./controllers/auth/index.js";
import { organizationRouter, invitationRouter } from "./controllers/organization/index.js";
import { monitorRouter } from "./controllers/monitor/index.js";
import { incidentRouter } from "./controllers/incident/index.js";
import { analyticsRouter } from "./controllers/analytics/index.js";
import { notificationRouter } from "./controllers/notification/index.js";

export const router = Router();

router.get("/health", (req, res) => send(res, RESPONSE.SUCCESS, { status: "ok" }));

router.get("/health/ready", async (req, res) => {
  try {
    await sequelize.query("SELECT 1");
    await getRedis().ping();
    return send(res, RESPONSE.SUCCESS, { database: "up", redis: "up" });
  } catch {
    return send(res, { code: 503, message: "Service unavailable" }, { database: "unknown", redis: "unknown" });
  }
});

router.use("/auth", authRouter);
router.use("/organizations", organizationRouter);
router.use("/invitations", invitationRouter);
router.use("/monitors", monitorRouter);
router.use("/incidents", incidentRouter);
router.use("/notifications", notificationRouter);
router.use("/", analyticsRouter);
