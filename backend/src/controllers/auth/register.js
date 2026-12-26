import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { registerUser } from "../../services/authService.js";
import { getRequestMeta, setSessionCookies } from "./apiHelper.js";

export const register = async (req, res) => {
  const { refreshToken, ...data } = await registerUser(req.validated.body, getRequestMeta(req));
  setSessionCookies(res, refreshToken);
  return send(res, RESPONSE.CREATED, data);
};
