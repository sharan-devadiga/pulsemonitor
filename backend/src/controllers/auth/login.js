import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { loginUser } from "../../services/authService.js";
import { getRequestMeta, setSessionCookies } from "./apiHelper.js";

export const login = async (req, res) => {
  const { refreshToken, ...data } = await loginUser(req.validated.body, getRequestMeta(req));
  setSessionCookies(res, refreshToken);
  return send(res, RESPONSE.SUCCESS, data);
};
