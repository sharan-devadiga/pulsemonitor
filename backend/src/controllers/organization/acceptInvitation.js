import { acceptInvitation as acceptUserInvitation } from "../../services/invitationService.js";
import { sendOrganization } from "./apiHelper.js";

export const acceptInvitation = async (req, res) =>
  sendOrganization(res, await acceptUserInvitation(req.user, req.validated.body.token));
