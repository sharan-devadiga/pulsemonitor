import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { getProfile } from "../../services/authService.js";

export const getMe = async (req, res) => send(res, RESPONSE.SUCCESS, await getProfile(req.user));
