import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { NotificationPreference } from "../../model/index.js";
import { scoped } from "../../helper/tenant.js";
import { DEFAULT_PREFERENCES, formatPreferences } from "./apiHelper.js";

export const getPreferences = async (req, res) => {
  const row = await NotificationPreference.findOne({
    where: scoped(req.org.id, { userId: req.user.id }),
  });
  return send(res, RESPONSE.SUCCESS, {
    preferences: row ? formatPreferences(row) : { ...DEFAULT_PREFERENCES },
  });
};
