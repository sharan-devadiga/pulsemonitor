import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { leaveOrganization as leaveCurrentOrganization } from "../../services/organizationService.js";

export const leaveOrganization = async (req, res) => {
  await leaveCurrentOrganization(req.org, req.user);
  return send(res, RESPONSE.SUCCESS);
};
