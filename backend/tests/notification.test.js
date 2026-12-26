import { describe, it, expect, beforeEach, afterAll, afterEach, vi } from "vitest";
import { Worker } from "bullmq";
import { env } from "../src/config/env.js";
import { QUEUE } from "../src/config/constants.js";
import request from "supertest";
import { createApp } from "../src/app.js";
import { sequelize } from "../src/helper/database.js";
import { closeRedis, createRedis } from "../src/helper/redis.js";
import { mailer } from "../src/helper/mailer.js";
import { closeQueues, notificationQueue } from "../src/queues/index.js";
import { createAlertLogs } from "../src/services/notificationService.js";
import {
  processNotification,
  recoverPendingNotifications,
} from "../src/services/notificationDelivery.js";
import { handleNotificationJob, RECOVERY_JOB } from "../src/workers/notificationProcessor.js";
import { buildAlertEmail } from "../src/notifications/templates/alertEmail.js";
import { Incident, NotificationLog, NotificationPreference } from "../src/model/index.js";
import { resetDatabase, resetRedis } from "./helpers.js";
import {
  addMember,
  authHeaders,
  createMonitor,
  createOrganization,
  createUser,
  createWorkspace,
} from "./factories.js";

const app = createApp();

afterAll(async () => {
  await closeQueues();
  await closeRedis();
  await sequelize.close();
});

beforeEach(async () => {
  await resetDatabase();
  await resetRedis();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const createIncident = (monitor, overrides = {}) =>
  Incident.create({
    organizationId: monitor.organizationId,
    monitorId: monitor.id,
    title: `${monitor.name} is down`,
    startedAt: new Date(Date.now() - 10 * 60 * 1000),
    lastErrorCode: "TIMEOUT",
    failedChecks: 3,
    ...overrides,
  });

const alertLogs = async (eventType, monitor, incident) => {
  const transaction = await sequelize.transaction();
  const ids = await createAlertLogs(
    {
      eventType,
      organizationId: monitor.organizationId,
      monitorId: monitor.id,
      incidentId: incident.id,
    },
    transaction,
  );
  await transaction.commit();
  return ids;
};

describe("notification preferences api", () => {
  it("returns defaults when nothing is stored", async () => {
    const { user, organization } = await createWorkspace();

    const res = await request(app)
      .get("/api/v1/notifications/preferences")
      .set(authHeaders(user, organization));

    expect(res.status).toBe(200);
    expect(res.body.responseData.preferences).toEqual({
      emailEnabled: true,
      onDown: true,
      onRecovery: true,
      onIncidentCreated: true,
      onIncidentResolved: true,
    });
    expect(await NotificationPreference.count()).toBe(0);
  });

  it("updates only the fields that were sent and keeps one row", async () => {
    const { user, organization } = await createWorkspace();
    const headers = authHeaders(user, organization);

    await request(app).put("/api/v1/notifications/preferences").set(headers).send({ onDown: false });
    const res = await request(app)
      .put("/api/v1/notifications/preferences")
      .set(headers)
      .send({ onRecovery: false });

    expect(res.status).toBe(200);
    expect(res.body.responseData.preferences).toEqual({
      emailEnabled: true,
      onDown: false,
      onRecovery: false,
      onIncidentCreated: true,
      onIncidentResolved: true,
    });
    expect(await NotificationPreference.count()).toBe(1);

    const read = await request(app).get("/api/v1/notifications/preferences").set(headers);
    expect(read.body.responseData.preferences.onDown).toBe(false);
  });

  it("rejects empty bodies, unknown keys and wrong types", async () => {
    const { user, organization } = await createWorkspace();
    const headers = authHeaders(user, organization);

    for (const body of [{}, { onDown: "yes" }, { emailEnabled: true, role: "owner" }]) {
      const res = await request(app).put("/api/v1/notifications/preferences").set(headers).send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
  });

  it("keeps preferences separate per user and per organization", async () => {
    const { user, owner, organization } = await createWorkspace("viewer");
    const secondOrg = await createOrganization(user, { name: "Second" });

    await request(app)
      .put("/api/v1/notifications/preferences")
      .set(authHeaders(user, organization))
      .send({ emailEnabled: false });

    const ownerRead = await request(app)
      .get("/api/v1/notifications/preferences")
      .set(authHeaders(owner, organization));
    const otherOrgRead = await request(app)
      .get("/api/v1/notifications/preferences")
      .set(authHeaders(user, secondOrg));

    expect(ownerRead.body.responseData.preferences.emailEnabled).toBe(true);
    expect(otherOrgRead.body.responseData.preferences.emailEnabled).toBe(true);
  });

  it("denies users who are not members", async () => {
    const { organization } = await createWorkspace();
    const outsider = await createUser();

    const res = await request(app)
      .put("/api/v1/notifications/preferences")
      .set(authHeaders(outsider, organization))
      .send({ onDown: false });

    expect(res.status).toBe(403);
    expect(await NotificationPreference.count()).toBe(0);
  });
});

describe("notification logs api", () => {
  const seedLogs = async (organization, monitor, incident, user) => {
    await NotificationLog.bulkCreate([
      { organizationId: organization.id, userId: user.id, monitorId: monitor.id, incidentId: incident.id, eventType: "monitor_down", recipient: "a@example.com", dedupeKey: `d1-${organization.id}`, status: "sent" },
      { organizationId: organization.id, userId: user.id, monitorId: monitor.id, incidentId: incident.id, eventType: "monitor_recovered", recipient: "b@example.com", dedupeKey: `d2-${organization.id}`, status: "failed", attempts: 5, lastError: "ECONNECTION: refused" },
      { organizationId: organization.id, userId: user.id, monitorId: monitor.id, incidentId: incident.id, eventType: "monitor_down", recipient: "c@example.com", dedupeKey: `d3-${organization.id}`, status: "pending" },
    ]);
  };

  it("lists logs for owners and admins with filters and pagination", async () => {
    const { user, organization } = await createWorkspace();
    const monitor = await createMonitor(organization);
    const incident = await createIncident(monitor);
    await seedLogs(organization, monitor, incident, user);
    const headers = authHeaders(user, organization);

    const all = await request(app).get("/api/v1/notifications/logs").set(headers);
    const failed = await request(app).get("/api/v1/notifications/logs?status=failed").set(headers);
    const down = await request(app).get("/api/v1/notifications/logs?eventType=monitor_down&limit=1&page=2").set(headers);

    expect(all.status).toBe(200);
    expect(all.body.responseData.pagination.total).toBe(3);
    expect(failed.body.responseData.items).toHaveLength(1);
    expect(failed.body.responseData.items[0]).toMatchObject({
      status: "failed",
      attempts: 5,
      lastError: "ECONNECTION: refused",
      recipient: "b@example.com",
    });
    expect(failed.body.responseData.items[0]).not.toHaveProperty("dedupeKey");
    expect(down.body.responseData.items).toHaveLength(1);
    expect(down.body.responseData.pagination).toMatchObject({ page: 2, limit: 1, total: 2, totalPages: 2 });
  });

  it("denies members and viewers", async () => {
    for (const role of ["member", "viewer"]) {
      const { user, organization } = await createWorkspace(role);
      const res = await request(app).get("/api/v1/notifications/logs").set(authHeaders(user, organization));
      expect(res.status, role).toBe(403);
    }
  });

  it("allows admins", async () => {
    const { user, organization } = await createWorkspace("admin");
    const res = await request(app).get("/api/v1/notifications/logs").set(authHeaders(user, organization));
    expect(res.status).toBe(200);
  });

  it("never returns logs of another organization", async () => {
    const mine = await createWorkspace();
    const other = await createWorkspace();
    const otherMonitor = await createMonitor(other.organization);
    const otherIncident = await createIncident(otherMonitor);
    await seedLogs(other.organization, otherMonitor, otherIncident, other.user);

    const res = await request(app)
      .get("/api/v1/notifications/logs")
      .set(authHeaders(mine.user, mine.organization));
    const forged = await request(app)
      .get("/api/v1/notifications/logs")
      .set(authHeaders(mine.user, other.organization));

    expect(res.body.responseData.items).toEqual([]);
    expect(forged.status).toBe(403);
  });

  it("validates filters", async () => {
    const { user, organization } = await createWorkspace();
    const res = await request(app)
      .get("/api/v1/notifications/logs?status=maybe&limit=1000")
      .set(authHeaders(user, organization));
    expect(res.status).toBe(400);
    expect(res.body.responseData.errors.map((item) => item.field).sort()).toEqual(["query.limit", "query.status"]);
  });
});

describe("alert log creation", () => {
  let owner;
  let organization;
  let monitor;
  let incident;

  beforeEach(async () => {
    ({ owner, organization } = await createWorkspace());
    monitor = await createMonitor(organization);
    incident = await createIncident(monitor);
  });

  const recipients = async () =>
    (await NotificationLog.findAll({ attributes: ["recipient"] })).map((log) => log.recipient).sort();

  it("creates one pending log per member with default preferences", async () => {
    const member = await createUser();
    await addMember(organization, member, "viewer");

    const ids = await alertLogs("monitor_down", monitor, incident);

    expect(ids).toHaveLength(2);
    expect(await recipients()).toEqual([owner.email, member.email].sort());
    const log = await NotificationLog.findByPk(ids[0]);
    expect(log).toMatchObject({ status: "pending", attempts: 0, channel: "email", eventType: "monitor_down" });
    expect(log.dedupeKey).toBe(`monitor_down:${incident.id}:${log.userId}`);
  });

  it("skips users with email disabled and inactive users", async () => {
    const muted = await createUser();
    const inactive = await createUser({ isActive: false });
    await addMember(organization, muted, "member");
    await addMember(organization, inactive, "member");
    await NotificationPreference.create({ userId: muted.id, organizationId: organization.id, emailEnabled: false });

    await alertLogs("monitor_down", monitor, incident);

    expect(await recipients()).toEqual([owner.email]);
  });

  it("sends down alerts when either onDown or onIncidentCreated is on", async () => {
    const downOnly = await createUser();
    const createdOnly = await createUser();
    const neither = await createUser();
    for (const user of [downOnly, createdOnly, neither]) await addMember(organization, user, "member");
    await NotificationPreference.bulkCreate([
      { userId: downOnly.id, organizationId: organization.id, onIncidentCreated: false },
      { userId: createdOnly.id, organizationId: organization.id, onDown: false },
      { userId: neither.id, organizationId: organization.id, onDown: false, onIncidentCreated: false },
    ]);

    await alertLogs("monitor_down", monitor, incident);

    expect(await recipients()).toEqual([owner.email, downOnly.email, createdOnly.email].sort());
  });

  it("sends recovery alerts when either onRecovery or onIncidentResolved is on", async () => {
    const recoveryOnly = await createUser();
    const neither = await createUser();
    for (const user of [recoveryOnly, neither]) await addMember(organization, user, "member");
    await NotificationPreference.bulkCreate([
      { userId: recoveryOnly.id, organizationId: organization.id, onIncidentResolved: false },
      { userId: neither.id, organizationId: organization.id, onRecovery: false, onIncidentResolved: false },
    ]);

    await alertLogs("monitor_recovered", monitor, incident);

    expect(await recipients()).toEqual([owner.email, recoveryOnly.email].sort());
  });

  it("sends manual resolution alerts only to users with onIncidentResolved", async () => {
    const off = await createUser();
    await addMember(organization, off, "member");
    await NotificationPreference.create({ userId: off.id, organizationId: organization.id, onIncidentResolved: false });

    await alertLogs("incident_resolved", monitor, incident);

    expect(await recipients()).toEqual([owner.email]);
  });

  it("does not notify members of other organizations", async () => {
    const outsider = await createUser();
    await createOrganization(outsider, { name: "Elsewhere" });

    await alertLogs("monitor_down", monitor, incident);

    expect(await recipients()).toEqual([owner.email]);
  });

  it("does not create duplicates when called again for the same event", async () => {
    const first = await alertLogs("monitor_down", monitor, incident);
    const second = await alertLogs("monitor_down", monitor, incident);

    expect(first).toHaveLength(1);
    expect(second).toEqual([]);
    expect(await NotificationLog.count()).toBe(1);
  });

  it("does not create duplicates under concurrent calls", async () => {
    await addMember(organization, await createUser(), "member");

    const results = await Promise.all(
      Array.from({ length: 6 }, () => alertLogs("monitor_down", monitor, incident)),
    );

    expect(results.flat()).toHaveLength(2);
    expect(await NotificationLog.count()).toBe(2);
  });

  it("allows different events for the same incident", async () => {
    await alertLogs("monitor_down", monitor, incident);
    await alertLogs("monitor_recovered", monitor, incident);

    expect(await NotificationLog.count()).toBe(2);
  });

  it("rejects unknown event types", async () => {
    const transaction = await sequelize.transaction();
    await expect(
      createAlertLogs(
        { eventType: "weekly_report", organizationId: organization.id, monitorId: monitor.id, incidentId: incident.id },
        transaction,
      ),
    ).rejects.toThrow("Unknown notification event");
    await transaction.rollback();
  });
});

describe("notification delivery", () => {
  let monitor;
  let incident;
  let logId;
  let sendMail;

  beforeEach(async () => {
    const { organization } = await createWorkspace();
    monitor = await createMonitor(organization, { name: "Checkout API", url: "https://shop.example.com/health" });
    incident = await createIncident(monitor);
    [logId] = await alertLogs("monitor_down", monitor, incident);
    sendMail = vi.spyOn(mailer, "sendMail").mockResolvedValue({ messageId: "test" });
  });

  it("sends the email once and marks the log as sent", async () => {
    const outcome = await processNotification(logId);

    expect(outcome.result).toBe("sent");
    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.subject).toBe("[Down] Checkout API is down");
    expect(mail.text).toContain("https://shop.example.com/health");
    expect(mail.text).toContain("Error: TIMEOUT");
    expect(mail.text).toContain(`/incidents/${incident.id}`);

    const log = await NotificationLog.findByPk(logId);
    expect(log.status).toBe("sent");
    expect(log.attempts).toBe(1);
    expect(log.sentAt).toBeInstanceOf(Date);
    expect(mail.to).toBe(log.recipient);
  });

  it("does not send again for a log that is already sent", async () => {
    await processNotification(logId);
    const second = await processNotification(logId);

    expect(second.result).toBe("skipped");
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it("sends once when the same log is processed concurrently", async () => {
    sendMail.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve({}), 50)));

    const outcomes = await Promise.all([
      processNotification(logId),
      processNotification(logId),
      processNotification(logId),
    ]);

    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(outcomes.filter((item) => item.result === "sent")).toHaveLength(1);
    expect(outcomes.filter((item) => item.result === "skipped")).toHaveLength(2);
  });

  it("records the failure, keeps the log pending and succeeds on a later attempt", async () => {
    sendMail.mockRejectedValueOnce(Object.assign(new Error("SMTP server unavailable\nextra line"), { code: "ECONNECTION" }));

    const failed = await processNotification(logId);
    let log = await NotificationLog.findByPk(logId);

    expect(failed.result).toBe("failed");
    expect(log.status).toBe("pending");
    expect(log.attempts).toBe(1);
    expect(log.lastError).toBe("ECONNECTION: SMTP server unavailable");
    expect(log.sentAt).toBeNull();

    const retried = await processNotification(logId);
    log = await NotificationLog.findByPk(logId);

    expect(retried.result).toBe("sent");
    expect(log.status).toBe("sent");
    expect(log.attempts).toBe(2);
    expect(log.lastError).toBeNull();
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it("marks the log as failed after the final attempt", async () => {
    sendMail.mockRejectedValue(new Error("mailbox unavailable"));

    await processNotification(logId, { finalAttempt: true });
    const log = await NotificationLog.findByPk(logId);

    expect(log.status).toBe("failed");
    expect(log.lastError).toBe("mailbox unavailable");
    const again = await processNotification(logId);
    expect(again.result).toBe("skipped");
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it("fails without retrying when the incident no longer exists", async () => {
    await Incident.destroy({ where: { id: incident.id } });
    await NotificationLog.update({ incidentId: null }, { where: { id: logId } });

    const outcome = await processNotification(logId);
    const log = await NotificationLog.findByPk(logId);

    expect(outcome.result).toBe("failed");
    expect(outcome.error).toBeUndefined();
    expect(log.status).toBe("failed");
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("ignores unknown log ids", async () => {
    const outcome = await processNotification("00000000-0000-4000-8000-000000000000");
    expect(outcome.result).toBe("skipped");
  });

  it("throws from the queue handler so BullMQ retries, and fails permanently on the last attempt", async () => {
    sendMail.mockRejectedValue(new Error("timeout"));
    const job = (attemptsMade) => ({ name: "send-email", data: { logId }, attemptsMade, opts: { attempts: 5 } });

    await expect(handleNotificationJob(job(0))).rejects.toThrow("timeout");
    expect((await NotificationLog.findByPk(logId)).status).toBe("pending");

    await expect(handleNotificationJob(job(4))).rejects.toThrow("timeout");
    const log = await NotificationLog.findByPk(logId);
    expect(log.status).toBe("failed");
    expect(log.attempts).toBe(2);
  });

  it("redacts configured SMTP secrets from stored errors", async () => {
    sendMail.mockRejectedValue(new Error(`Invalid login for ${"x".repeat(400)}`));

    await processNotification(logId);
    const log = await NotificationLog.findByPk(logId);

    expect(log.lastError.length).toBeLessThanOrEqual(255);
  });
});

describe("alert email template", () => {
  const base = {
    monitor: { name: "Plain", url: "https://example.com" },
    incident: {
      id: "11111111-1111-4111-8111-111111111111",
      startedAt: new Date("2026-03-01T10:00:00Z"),
      resolvedAt: null,
      lastErrorCode: "DNS_ERROR",
      resolutionNote: null,
    },
  };

  it("escapes monitor names, urls and notes in the html body", () => {
    const email = buildAlertEmail({
      eventType: "incident_resolved",
      monitor: { name: "<script>alert(1)</script>", url: 'https://example.com/?a=1&b="2"' },
      incident: {
        ...base.incident,
        resolvedAt: new Date("2026-03-01T10:30:00Z"),
        resolutionNote: "<img src=x onerror=alert(1)>",
      },
    });

    expect(email.html).not.toContain("<script>");
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(email.html).toContain("a=1&amp;b=&quot;2&quot;");
    expect(email.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("keeps the subject on a single line", () => {
    const email = buildAlertEmail({
      eventType: "monitor_down",
      monitor: { name: "Line one\r\nBcc: attacker@example.com", url: "https://example.com" },
      incident: base.incident,
    });

    expect(email.subject).not.toMatch(/[\r\n]/);
  });

  it("shows resolution time and duration for recovery emails", () => {
    const email = buildAlertEmail({
      eventType: "monitor_recovered",
      ...base,
      incident: { ...base.incident, resolvedAt: new Date("2026-03-01T11:05:30Z") },
    });

    expect(email.subject).toBe("[Recovered] Plain is back up");
    expect(email.text).toContain("Started: 2026-03-01 10:00:00 UTC");
    expect(email.text).toContain("Resolved: 2026-03-01 11:05:30 UTC");
    expect(email.text).toContain("Duration: 1h 5m 30s");
  });

  it("uses a distinct subject for manual resolution", () => {
    const email = buildAlertEmail({
      eventType: "incident_resolved",
      ...base,
      incident: { ...base.incident, resolvedAt: new Date("2026-03-01T10:10:00Z"), resolutionNote: "Fixed the config" },
    });

    expect(email.subject).toBe("[Resolved] Incident on Plain was resolved");
    expect(email.text).toContain("Note: Fixed the config");
  });

  it("rejects unknown events", () => {
    expect(() => buildAlertEmail({ eventType: "other", ...base })).toThrow("Unknown notification event");
  });
});

describe("pending notification recovery", () => {
  const age = (id, minutes) =>
    sequelize.query("UPDATE notification_logs SET created_at = NOW() - make_interval(mins => :minutes) WHERE id = :id", {
      replacements: { id, minutes },
    });

  it("re-enqueues only old pending logs", async () => {
    const { organization, owner } = await createWorkspace();
    const monitor = await createMonitor(organization);
    const oldIncident = await createIncident(monitor);
    const [oldPending] = await alertLogs("monitor_down", monitor, oldIncident);
    const [freshPending] = await alertLogs("monitor_recovered", monitor, oldIncident);
    const [oldSent] = await alertLogs("incident_resolved", monitor, oldIncident);
    await NotificationLog.update({ status: "sent", sentAt: new Date() }, { where: { id: oldSent } });
    await age(oldPending, 10);
    await age(oldSent, 10);

    const count = await recoverPendingNotifications();

    expect(count).toBe(1);
    const queue = notificationQueue();
    const job = await queue.getJob(`notify-${oldPending}`);
    expect(job.data).toEqual({ logId: oldPending });
    expect(job.opts.attempts).toBe(5);
    expect(await queue.getJob(`notify-${freshPending}`)).toBeUndefined();
    expect(await queue.getJob(`notify-${oldSent}`)).toBeUndefined();
    expect(owner).toBeDefined();
  });

  it("does not queue a second job for a log that already has an active job", async () => {
    const { organization } = await createWorkspace();
    const monitor = await createMonitor(organization);
    const incident = await createIncident(monitor);
    const [logId] = await alertLogs("monitor_down", monitor, incident);
    await age(logId, 10);

    expect(await recoverPendingNotifications()).toBe(1);
    expect(await recoverPendingNotifications()).toBe(0);

    const counts = await notificationQueue().getJobCounts("waiting", "delayed", "active");
    expect(counts.waiting + counts.delayed + counts.active).toBe(1);
  });

  it("replaces a finished job that left the log pending", async () => {
    const { organization } = await createWorkspace();
    const monitor = await createMonitor(organization);
    const incident = await createIncident(monitor);
    const [logId] = await alertLogs("monitor_down", monitor, incident);
    await age(logId, 10);
    await recoverPendingNotifications();

    const queue = notificationQueue();
    await queue.remove(`notify-${logId}`);
    await queue.add("send-email", { logId }, { jobId: `notify-${logId}`, attempts: 1 });
    const failing = new Worker(
      QUEUE.NOTIFICATIONS,
      async () => {
        throw new Error("lost");
      },
      { connection: createRedis(), prefix: `${env.redisPrefix}:bull` },
    );
    await new Promise((resolve) => failing.once("failed", resolve));
    await failing.close();
    const stale = await queue.getJob(`notify-${logId}`);
    expect(await stale.getState()).toBe("failed");

    expect(await recoverPendingNotifications()).toBe(1);
    expect(await (await queue.getJob(`notify-${logId}`)).getState()).toBe("waiting");
  });

  it("runs from the recurring queue job", async () => {
    const { organization } = await createWorkspace();
    const monitor = await createMonitor(organization);
    const incident = await createIncident(monitor);
    const [logId] = await alertLogs("monitor_down", monitor, incident);
    await age(logId, 10);

    const result = await handleNotificationJob({ name: RECOVERY_JOB, data: {}, opts: {}, attemptsMade: 0 });

    expect(result).toEqual({ requeued: 1 });
  });
});
