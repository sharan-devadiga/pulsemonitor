import { RESPONSE } from "../../config/global.js";
import { createOrganizationForUser } from "../../services/organizationService.js";
import { sendOrganization } from "./apiHelper.js";

export const createOrganization = async (req, res) => {
  const organization = await createOrganizationForUser(req.user, req.validated.body.name);
  return sendOrganization(res, organization, RESPONSE.CREATED);
};
