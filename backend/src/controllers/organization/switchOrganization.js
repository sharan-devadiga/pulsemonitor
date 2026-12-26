import { switchOrganization as switchUserOrganization } from "../../services/organizationService.js";
import { sendOrganization } from "./apiHelper.js";

export const switchOrganization = async (req, res) => {
  const organization = await switchUserOrganization(req.user, req.validated.body.organizationId);
  return sendOrganization(res, organization);
};
