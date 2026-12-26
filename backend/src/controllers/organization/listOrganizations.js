import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { listOrganizationsForUser } from "../../services/organizationService.js";

export const listOrganizations = async (req, res) => {
  const organizations = await listOrganizationsForUser(req.user.id);
  return send(res, RESPONSE.SUCCESS, { organizations });
};
