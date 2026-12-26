import { getCurrentOrganization as loadCurrentOrganization } from "../../services/organizationService.js";
import { sendOrganization } from "./apiHelper.js";

export const getCurrentOrganization = async (req, res) =>
  sendOrganization(res, await loadCurrentOrganization(req.org));
