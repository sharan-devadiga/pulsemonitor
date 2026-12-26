import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { revokeInvitation as revokeOrganizationInvitation } from "../../services/invitationService.js";

export const revokeInvitation = async (req, res) => {
  await revokeOrganizationInvitation(req.org, req.validated.params.id);
  return send(res, RESPONSE.SUCCESS);
};
