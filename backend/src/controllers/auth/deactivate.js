import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { deactivateAccount } from "../../services/authService.js";
import { clearSessionCookies } from "./apiHelper.js";

export const deactivate = async (req, res) => {
  await deactivateAccount(req.user.id, req.validated.body);
  clearSessionCookies(res);
  return send(res, RESPONSE.SUCCESS);
};
