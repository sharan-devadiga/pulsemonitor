import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { refreshSession } from "../../services/authService.js";
import { clearSessionCookies, getRefreshToken, getRequestMeta, setSessionCookies } from "./apiHelper.js";

export const refresh = async (req, res) => {
  try {
    const { refreshToken, accessToken } = await refreshSession(getRefreshToken(req), getRequestMeta(req));
    setSessionCookies(res, refreshToken);
    return send(res, RESPONSE.SUCCESS, { accessToken });
  } catch (error) {
    clearSessionCookies(res);
    throw error;
  }
};
