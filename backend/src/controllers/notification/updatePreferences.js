import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";
import { sequelize } from "../../helper/database.js";
import { NotificationPreference } from "../../model/index.js";
import { scoped } from "../../helper/tenant.js";
import { formatPreferences } from "./apiHelper.js";

export const updatePreferences = async (req, res) => {
  const where = scoped(req.org.id, { userId: req.user.id });

  const row = await sequelize.transaction(async (transaction) => {
    await NotificationPreference.bulkCreate([where], { ignoreDuplicates: true, transaction });
    const existing = await NotificationPreference.findOne({
      where,
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    return existing.update(req.validated.body, { transaction });
  });

  return send(res, RESPONSE.SUCCESS, { preferences: formatPreferences(row) });
};
