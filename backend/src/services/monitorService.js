import { Op } from "sequelize";
import { INCIDENT_STATUS } from "../config/constants.js";
import { RESPONSE } from "../config/global.js";
import { AppError } from "../helper/appError.js";
import { encrypt } from "../helper/crypto.js";
import { scoped } from "../helper/tenant.js";
import { Incident, Monitor, MonitorHeader } from "../model/index.js";
import { assertSafeUrl, GuardError } from "../utils/urlGuard.js";

export const assertTargetAllowed = async (url) => {
  try {
    await assertSafeUrl(url);
  } catch (error) {
    if (!(error instanceof GuardError) || error.code === "DNS_ERROR") return;
    throw new AppError(RESPONSE.VALIDATION_FAILED, null, {
      errors: [{ field: "url", message: `URL ${error.message}` }],
    });
  }
};

export const findMonitor = async (organizationId, id, { transaction, withHeaders = false } = {}) => {
  const monitor = await Monitor.findOne({
    where: scoped(organizationId, { id }),
    include: withHeaders ? [MonitorHeader] : [],
    transaction,
  });
  if (!monitor) throw new AppError(RESPONSE.NOT_FOUND, "Monitor");
  return monitor;
};

export const assertNameAvailable = async (organizationId, name, excludeId, transaction) => {
  const where = scoped(organizationId, { name });
  if (excludeId) where.id = { [Op.ne]: excludeId };
  if (await Monitor.findOne({ where, attributes: ["id"], transaction })) {
    throw new AppError(RESPONSE.ALREADY_EXISTS, "Monitor name");
  }
};

export const replaceHeaders = async (monitorId, headers, transaction) => {
  await MonitorHeader.destroy({ where: { monitorId }, transaction });
  if (!headers.length) return;
  await MonitorHeader.bulkCreate(
    headers.map((header) => ({
      monitorId,
      headerName: header.name,
      headerValueEncrypted: encrypt(header.value),
    })),
    { transaction },
  );
};

export const findOpenIncidentFor = (monitorId) =>
  Incident.findOne({
    where: { monitorId, status: [INCIDENT_STATUS.OPEN, INCIDENT_STATUS.INVESTIGATING] },
    attributes: ["id", "status", "title", "startedAt"],
  });
