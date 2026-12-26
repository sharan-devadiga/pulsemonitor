import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { updateProfile } from "../../services/authService.js";

export const updateMe = async (req, res) => {
  const user = await updateProfile(req.user.id, req.validated.body);
  return send(res, RESPONSE.SUCCESS, { user });
};
