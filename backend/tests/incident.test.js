import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { sequelize } from "../src/helper/database.js";
import { closeRedis } from "../src/helper/redis.js";
import { closeQueues } from "../src/queues/index.js";
import { recordCheckResult } from "../src/services/incidentService.js";
import { Incident, NotificationLog } from "../src/model/index.js";
import { resetDatabase, resetRedis } from "./helpers.js";
import { addMember, authHeaders, createMonitor, createUser, createWorkspace } from "./factories.js";

const app = createApp();
const bad = { isSuccess: false, statusCode: 503, responseTimeMs: 90, errorCode: "STATUS_MISMATCH", errorMessage: "Unexpected status code 503" };
const ok = { isSuccess: true, statusCode: 200, responseTimeMs: 90, errorCode: null, errorMessage: null };

const fail = async (monitor, times = 3) => {
  for (let index = 0; index < times; index += 1) await recordCheckResult({ monitorId: monitor.id, result: bad });
};

const get = (path, headers) => request(app).get(`/api/v1${path}`).set(headers);
const post = (path, headers, body = {}) => request(app).post(`/api/v1${path}`).set(headers).send(body);

beforeEach(async () => {
  await resetDatabase();
  await resetRedis();
});

afterAll(async () => {
  await closeQueues();
  await closeRedis();
  await sequelize.close();
});

describe("incident listing and details", () => {
  it("lists incidents with monitor details and filters", async () => {
    const { user, organization } = await createWorkspace();
    const first = await createMonitor(organization, { name: "First" });
    const second = await createMonitor(organization, { name: "Second" });
    await fail(first);
    await fail(second);
    await recordCheckResult({ monitorId: second.id, result: ok });
    await recordCheckResult({ monitorId: second.id, result: ok });
    const headers = authHeaders(user, organization);

    const all = await get("/incidents", headers);
    expect(all.body.responseData.pagination.total).toBe(2);
    expect(all.body.responseData.items[0]).toHaveProperty("monitorName");

    const open = await get("/incidents?status=open", headers);
    expect(open.body.responseData.items.map((item) => item.monitorName)).toEqual(["First"]);

    const byMonitor = await get(`/incidents?monitorId=${second.id}`, headers);
    expect(byMonitor.body.responseData.items.map((item) => item.status)).toEqual(["resolved"]);

    expect((await get("/incidents?status=bogus", headers)).status).toBe(400);
  });

  it("returns the timeline and failed checks for one incident", async () => {
    const { user, organization } = await createWorkspace();
    const monitor = await createMonitor(organization, { name: "Checkout" });
    await fail(monitor, 5);
    const incident = await Incident.findOne();
    const res = await get(`/incidents/${incident.id}`, authHeaders(user, organization));

    expect(res.status).toBe(200);
    const data = res.body.responseData;
    expect(data.incident).toMatchObject({ status: "open", monitorName: "Checkout", failedChecks: 3, lastErrorCode: "STATUS_MISMATCH" });
    expect(data.timeline.map((entry) => entry.type)).toEqual(["started"]);
    expect(data.failedResults).toHaveLength(3);
    expect(data.failedResults.every((item) => item.isSuccess === false)).toBe(true);
  });

  it("does not show incidents of another organization", async () => {
    const mine = await createWorkspace();
    const theirs = await createWorkspace();
    const monitor = await createMonitor(theirs.organization);
    await fail(monitor);
    const incident = await Incident.findOne();

    const headers = authHeaders(mine.user, mine.organization);
    expect((await get(`/incidents/${incident.id}`, headers)).status).toBe(404);
    expect((await get("/incidents", headers)).body.responseData.items).toEqual([]);
    expect((await post(`/incidents/${incident.id}/acknowledge`, headers)).status).toBe(404);
    expect((await post(`/incidents/${incident.id}/resolve`, headers)).status).toBe(404);
    expect((await Incident.findOne()).status).toBe("open");
  });
});

describe("acknowledging and resolving", () => {
  it("moves an incident through investigating to resolved with a note", async () => {
    const { user, organization } = await createWorkspace();
    const monitor = await createMonitor(organization);
    await fail(monitor);
    const incident = await Incident.findOne();
    const headers = authHeaders(user, organization);

    const ack = await post(`/incidents/${incident.id}/acknowledge`, headers);
    expect(ack.body.responseData.incident.status).toBe("investigating");
    expect(ack.body.responseData.incident.acknowledgedBy).toMatchObject({ id: user.id });
    expect((await post(`/incidents/${incident.id}/acknowledge`, headers)).status).toBe(409);

    const resolved = await post(`/incidents/${incident.id}/resolve`, headers, { note: "Rolled back release" });
    expect(resolved.status).toBe(200);
    expect(resolved.body.responseData.incident).toMatchObject({ status: "resolved", resolutionType: "manual", resolutionNote: "Rolled back release" });
    expect((await post(`/incidents/${incident.id}/resolve`, headers)).status).toBe(409);
    expect((await post(`/incidents/${incident.id}/acknowledge`, headers)).status).toBe(409);

    const detail = await get(`/incidents/${incident.id}`, headers);
    expect(detail.body.responseData.timeline.map((entry) => entry.type)).toEqual(["started", "acknowledged", "resolved"]);
    expect(await NotificationLog.count({ where: { eventType: "incident_resolved" } })).toBe(1);
  });

  it("blocks viewers from changing incidents but lets them read", async () => {
    const owner = await createWorkspace();
    const viewer = await createUser();
    await addMember(owner.organization, viewer, "viewer");
    const monitor = await createMonitor(owner.organization);
    await fail(monitor);
    const incident = await Incident.findOne();
    const headers = authHeaders(viewer, owner.organization);

    expect((await post(`/incidents/${incident.id}/acknowledge`, headers)).status).toBe(403);
    expect((await post(`/incidents/${incident.id}/resolve`, headers)).status).toBe(403);
    expect((await get(`/incidents/${incident.id}`, headers)).status).toBe(200);
  });

  it("rejects an empty or oversized resolution note", async () => {
    const { user, organization } = await createWorkspace();
    const monitor = await createMonitor(organization);
    await fail(monitor);
    const incident = await Incident.findOne();
    const headers = authHeaders(user, organization);

    expect((await post(`/incidents/${incident.id}/resolve`, headers, { note: "" })).status).toBe(400);
    expect((await post(`/incidents/${incident.id}/resolve`, headers, { note: "x".repeat(2001) })).status).toBe(400);
    expect((await Incident.findOne()).status).toBe("open");
  });
});
