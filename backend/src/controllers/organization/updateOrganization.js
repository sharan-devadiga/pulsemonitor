import { updateCurrentOrganization } from "../../services/organizationService.js";
import { sendOrganization } from "./apiHelper.js";

export const updateOrganization = async (req, res) =>
  sendOrganization(res, await updateCurrentOrganization(req.org, req.validated.body));
