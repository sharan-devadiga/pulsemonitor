import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { createInvitation as createOrganizationInvitation } from "../../services/invitationService.js";

export const createInvitation = async (req, res) => {
  const invitation = await createOrganizationInvitation(req.org, req.user, req.validated.body);
  return send(res, RESPONSE.CREATED, { invitation });
};
