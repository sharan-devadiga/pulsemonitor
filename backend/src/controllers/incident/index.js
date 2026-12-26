import { Router } from "express";
import { ROLES } from "../../config/constants.js";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { orgContext } from "../../middlewares/orgContext.js";
import { validate } from "../../middlewares/validate.js";
import { incidentIdParams, listIncidentsQuery, resolveIncidentBody } from "../../validators/incidentValidator.js";
import { acknowledgeIncident } from "./acknowledgeIncident.js";
import { getIncident } from "./getIncident.js";
import { listIncidents } from "./listIncidents.js";
import { resolveIncident } from "./resolveIncident.js";

export const incidentRouter = Router();

incidentRouter.use(authenticate, orgContext);

incidentRouter.get("/", validate({ query: listIncidentsQuery }), listIncidents);
incidentRouter.get("/:id", validate({ params: incidentIdParams }), getIncident);
incidentRouter.post("/:id/acknowledge", authorize(ROLES.WRITERS), validate({ params: incidentIdParams }), acknowledgeIncident);
incidentRouter.post("/:id/resolve", authorize(ROLES.WRITERS), validate({ params: incidentIdParams, body: resolveIncidentBody }), resolveIncident);
