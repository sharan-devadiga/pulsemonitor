import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { listInvitations as listOrganizationInvitations } from "../../services/invitationService.js";

export const listInvitations = async (req, res) => {
  const invitations = await listOrganizationInvitations(req.org);
  return send(res, RESPONSE.SUCCESS, { invitations });
};
