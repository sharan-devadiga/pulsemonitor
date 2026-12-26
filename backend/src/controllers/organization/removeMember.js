import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { removeMember as removeOrganizationMember } from "../../services/organizationService.js";

export const removeMember = async (req, res) => {
  await removeOrganizationMember(req.org, req.validated.params.userId);
  return send(res, RESPONSE.SUCCESS);
};
