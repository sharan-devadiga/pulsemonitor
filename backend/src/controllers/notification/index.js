import { Router } from "express";
import { ROLES } from "../../config/constants.js";
import { authenticate } from "../../middlewares/authenticate.js";
import { orgContext } from "../../middlewares/orgContext.js";
import { authorize } from "../../middlewares/authorize.js";
import { validate } from "../../middlewares/validate.js";
import { listLogsQuery, updatePreferencesBody } from "../../validators/notificationValidator.js";
import { getPreferences } from "./getPreferences.js";
import { updatePreferences } from "./updatePreferences.js";
import { listLogs } from "./listLogs.js";

export const notificationRouter = Router();

notificationRouter.use(authenticate, orgContext);

notificationRouter.get("/preferences", authorize(ROLES.ALL), getPreferences);

notificationRouter.put(
  "/preferences",
  authorize(ROLES.ALL),
  validate({ body: updatePreferencesBody }),
  updatePreferences,
);

notificationRouter.get(
  "/logs",
  authorize(ROLES.MANAGERS),
  validate({ query: listLogsQuery }),
  listLogs,
);
