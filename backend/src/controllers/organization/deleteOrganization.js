import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { deleteCurrentOrganization } from "../../services/organizationService.js";

export const deleteOrganization = async (req, res) => {
  await deleteCurrentOrganization(req.org, req.validated.body.confirmName);
  return send(res, RESPONSE.SUCCESS);
};
