import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { reactivateAccount } from "../../services/authService.js";

export const reactivate = async (req, res) => {
  await reactivateAccount(req.validated.body);
  return send(res, RESPONSE.SUCCESS);
};
