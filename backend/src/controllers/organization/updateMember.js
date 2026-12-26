import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { updateMemberRole } from "../../services/organizationService.js";

export const updateMember = async (req, res) => {
  const { userId } = req.validated.params;
  const member = await updateMemberRole(req.org, req.user, userId, req.validated.body.role);
  return send(res, RESPONSE.SUCCESS, { member });
};
