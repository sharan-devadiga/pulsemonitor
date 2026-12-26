import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { listMembers as listOrganizationMembers } from "../../services/organizationService.js";

export const listMembers = async (req, res) => {
  const members = await listOrganizationMembers(req.org);
  return send(res, RESPONSE.SUCCESS, { members });
};
