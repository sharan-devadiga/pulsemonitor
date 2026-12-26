import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { resetPassword as resetUserPassword } from "../../services/authService.js";
import { clearSessionCookies } from "./apiHelper.js";

export const resetPassword = async (req, res) => {
  await resetUserPassword(req.validated.body);
  clearSessionCookies(res);
  return send(res, RESPONSE.SUCCESS);
};
