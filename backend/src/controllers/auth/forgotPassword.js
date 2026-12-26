import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { requestPasswordReset } from "../../services/authService.js";

export const forgotPassword = async (req, res) => {
  await requestPasswordReset(req.validated.body);
  return send(res, RESPONSE.SUCCESS);
};
