import { INCIDENT_STATUS, MONITOR_LIMITS, MONITOR_STATUS, NOTIFICATION_EVENT, RESOLUTION_TYPE, TRIGGER } from "../config/constants.js";
import { RESPONSE } from "../config/global.js";
import { AppError } from "../helper/appError.js";
import { sequelize } from "../helper/database.js";
import { scoped } from "../helper/tenant.js";
import { Incident, Monitor, MonitoringResult, Organization } from "../model/index.js";
import { createAlertLogs, enqueueNotifications } from "./notificationService.js";

const findOpenIncident = (monitorId, transaction) =>
  Incident.findOne({
    where: { monitorId, status: [INCIDENT_STATUS.OPEN, INCIDENT_STATUS.INVESTIGATING] },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

const nextCheckDelaySeconds = (monitor, isFailure, isConfirming) =>
  isFailure && isConfirming
    ? Math.min(monitor.intervalSeconds, MONITOR_LIMITS.CONFIRM_RECHECK_SECONDS)
    : monitor.intervalSeconds;

export const recordCheckResult = async ({ monitorId, claimToken = null, result, trigger = TRIGGER.SCHEDULED }) => {
  const logIds = [];

  const outcome = await sequelize.transaction(async (transaction) => {
    const monitor = await Monitor.findByPk(monitorId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!monitor) return { skipped: true };

    const baseResult = {
      monitorId: monitor.id,
      organizationId: monitor.organizationId,
      isSuccess: result.isSuccess,
      statusCode: result.statusCode ?? null,
      responseTimeMs: result.responseTimeMs ?? null,
      errorCode: result.errorCode ?? null,
      errorMessage: result.errorMessage ?? null,
      trigger,
      checkedAt: result.checkedAt ?? new Date(),
    };

    if (trigger === TRIGGER.MANUAL) {
      const saved = await MonitoringResult.create(baseResult, { transaction });
      return { skipped: false, result: saved };
    }

    if (monitor.isPaused || (claimToken && monitor.claimToken !== claimToken)) {
      return { skipped: true };
    }

    const organization = await Organization.findByPk(monitor.organizationId, { transaction });
    const now = new Date();
    let incident = await findOpenIncident(monitor.id, transaction);
    let opened = false;
    let recovered = false;

    if (result.isSuccess) {
      monitor.consecutiveFailures = 0;
      monitor.consecutiveSuccesses += 1;

      if (monitor.status === MONITOR_STATUS.UNKNOWN) {
        monitor.status = MONITOR_STATUS.UP;
        monitor.lastStatusChangeAt = now;
      } else if (monitor.status === MONITOR_STATUS.DOWN && monitor.consecutiveSuccesses >= organization.recoveryThreshold) {
        monitor.status = MONITOR_STATUS.UP;
        monitor.lastStatusChangeAt = now;
        recovered = true;
      }
    } else {
      monitor.consecutiveSuccesses = 0;
      monitor.consecutiveFailures += 1;

      if (monitor.consecutiveFailures >= organization.failureThreshold) {
        if (monitor.status !== MONITOR_STATUS.DOWN) {
          monitor.status = MONITOR_STATUS.DOWN;
          monitor.lastStatusChangeAt = now;
        }
        if (!incident) {
          incident = await Incident.create(
            {
              organizationId: monitor.organizationId,
              monitorId: monitor.id,
              status: INCIDENT_STATUS.OPEN,
              title: `${monitor.name} is down`,
              startedAt: baseResult.checkedAt,
              lastErrorCode: result.errorCode ?? null,
              failedChecks: 0,
            },
            { transaction },
          );
          opened = true;
        }
      }
    }

    if (incident && !result.isSuccess) {
      incident.failedChecks += 1;
      incident.lastErrorCode = result.errorCode ?? incident.lastErrorCode;
    }

    const saved = await MonitoringResult.create(
      { ...baseResult, incidentId: incident ? incident.id : null },
      { transaction },
    );

    if (recovered && incident) {
      incident.status = INCIDENT_STATUS.RESOLVED;
      incident.resolvedAt = now;
      incident.resolutionType = RESOLUTION_TYPE.AUTO;
    }
    if (incident) await incident.save({ transaction });

    const isConfirming = !result.isSuccess && monitor.status !== MONITOR_STATUS.DOWN;
    const delay = nextCheckDelaySeconds(monitor, !result.isSuccess, isConfirming);
    monitor.lastCheckedAt = now;
    monitor.nextCheckAt = new Date(now.getTime() + delay * 1000);
    monitor.claimedAt = null;
    monitor.claimToken = null;
    monitor.claimExpiresAt = null;
    await monitor.save({ transaction });

    if (opened) {
      logIds.push(
        ...(await createAlertLogs(
          {
            eventType: NOTIFICATION_EVENT.MONITOR_DOWN,
            organizationId: monitor.organizationId,
            monitorId: monitor.id,
            incidentId: incident.id,
          },
          transaction,
        )),
      );
    }
    if (recovered && incident) {
      logIds.push(
        ...(await createAlertLogs(
          {
            eventType: NOTIFICATION_EVENT.MONITOR_RECOVERED,
            organizationId: monitor.organizationId,
            monitorId: monitor.id,
            incidentId: incident.id,
          },
          transaction,
        )),
      );
    }

    return { skipped: false, result: saved, incident, opened, recovered };
  });

  await enqueueNotifications(logIds);
  return outcome;
};

const lockIncident = async (organizationId, id, transaction) => {
  const incident = await Incident.findOne({
    where: scoped(organizationId, { id }),
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (!incident) throw new AppError(RESPONSE.NOT_FOUND, "Incident");
  return incident;
};

export const acknowledgeIncident = async ({ organizationId, id, userId }) =>
  sequelize.transaction(async (transaction) => {
    const incident = await lockIncident(organizationId, id, transaction);
    if (incident.status === INCIDENT_STATUS.RESOLVED) {
      throw new AppError({ ...RESPONSE.CONFLICT, message: "Incident is already resolved" });
    }
    if (incident.status === INCIDENT_STATUS.INVESTIGATING) {
      throw new AppError({ ...RESPONSE.CONFLICT, message: "Incident is already being investigated" });
    }
    incident.status = INCIDENT_STATUS.INVESTIGATING;
    incident.acknowledgedBy = userId;
    incident.acknowledgedAt = new Date();
    await incident.save({ transaction });
    return incident;
  });

export const resolveIncidentManually = async ({ organizationId, id, userId, note }) => {
  const logIds = [];

  const incident = await sequelize.transaction(async (transaction) => {
    const target = await lockIncident(organizationId, id, transaction);
    if (target.status === INCIDENT_STATUS.RESOLVED) {
      throw new AppError({ ...RESPONSE.CONFLICT, message: "Incident is already resolved" });
    }

    await Monitor.findByPk(target.monitorId, { transaction, lock: transaction.LOCK.UPDATE });
    await Monitor.update({ consecutiveFailures: 0 }, { where: { id: target.monitorId }, transaction });

    target.status = INCIDENT_STATUS.RESOLVED;
    target.resolvedAt = new Date();
    target.resolutionType = RESOLUTION_TYPE.MANUAL;
    target.resolvedBy = userId;
    target.resolutionNote = note ?? null;
    await target.save({ transaction });

    logIds.push(
      ...(await createAlertLogs(
        {
          eventType: NOTIFICATION_EVENT.INCIDENT_RESOLVED,
          organizationId,
          monitorId: target.monitorId,
          incidentId: target.id,
        },
        transaction,
      )),
    );
    return target;
  });

  await enqueueNotifications(logIds);
  return incident;
};
