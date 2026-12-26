import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { logoutAllSessions } from "../../services/authService.js";
import { clearSessionCookies } from "./apiHelper.js";

export const logoutAll = async (req, res) => {
  await logoutAllSessions(req.user.id);
  clearSessionCookies(res);
  return send(res, RESPONSE.SUCCESS);
};
