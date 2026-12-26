import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { changePassword as changeUserPassword } from "../../services/authService.js";
import { getRefreshToken } from "./apiHelper.js";

export const changePassword = async (req, res) => {
  await changeUserPassword(req.user.id, req.validated.body, getRefreshToken(req));
  return send(res, RESPONSE.SUCCESS);
};
