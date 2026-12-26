import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { logoutSession } from "../../services/authService.js";
import { clearSessionCookies, getRefreshToken } from "./apiHelper.js";

export const logout = async (req, res) => {
  await logoutSession(getRefreshToken(req));
  clearSessionCookies(res);
  return send(res, RESPONSE.SUCCESS);
};
