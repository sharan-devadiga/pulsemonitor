import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { sequelize } from "../src/helper/database.js";
import { closeRedis } from "../src/helper/redis.js";
import { closeQueues } from "../src/queues/index.js";
import { Monitor, MonitorHeader, MonitoringResult } from "../src/model/index.js";
import { resetDatabase, resetRedis } from "./helpers.js";
import { addMember, authHeaders, createMonitor, createUser, createWorkspace } from "./factories.js";

const app = createApp();
const target = "https://93.184.216.34/health";

const post = (path, headers, body) => request(app).post(`/api/v1${path}`).set(headers).send(body);
const patch = (path, headers, body) => request(app).patch(`/api/v1${path}`).set(headers).send(body);
const get = (path, headers) => request(app).get(`/api/v1${path}`).set(headers);
const del = (path, headers) => request(app).delete(`/api/v1${path}`).set(headers);

beforeEach(async () => {
  await resetDatabase();
  await resetRedis();
});

afterAll(async () => {
  await closeQueues();
  await closeRedis();
  await sequelize.close();
});

describe("creating monitors", () => {
  it("creates a monitor with defaults and encrypted headers that are never returned", async () => {
    const { user, organization } = await createWorkspace();
    const res = await post("/monitors", authHeaders(user, organization), {
      name: "API",
      url: target,
      headers: [{ name: "Authorization", value: "Bearer super-secret-value" }],
    });

    expect(res.status).toBe(201);
    const { monitor } = res.body.responseData;
    expect(monitor).toMatchObject({
      name: "API",
      method: "GET",
      intervalSeconds: 300,
      timeoutMs: 10000,
      expectedStatusCodes: [200],
      status: "unknown",
      isPaused: false,
      headers: [{ name: "Authorization" }],
    });
    expect(JSON.stringify(res.body)).not.toContain("super-secret-value");

    const stored = await MonitorHeader.findOne();
    expect(stored.headerValueEncrypted).not.toContain("super-secret-value");
    expect(stored.headerName).toBe("Authorization");

    const fetched = await get(`/monitors/${monitor.id}`, authHeaders(user, organization));
    expect(JSON.stringify(fetched.body)).not.toContain("super-secret-value");
  });

  it("schedules the first check immediately", async () => {
    const { user, organization } = await createWorkspace();
    const res = await post("/monitors", authHeaders(user, organization), { name: "A", url: target });
    const nextCheckAt = new Date(res.body.responseData.monitor.nextCheckAt).getTime();
    expect(nextCheckAt).toBeLessThanOrEqual(Date.now() + 1000);
  });

  it.each([
    "http://127.0.0.1/",
    "http://localhost:8080/",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/",
    "http://[::1]/",
    "http://2130706433/",
    "ftp://93.184.216.34/",
    "http://user:pass@93.184.216.34/",
    "https://93.184.216.34:22/",
  ])("rejects the private or unsafe target %s", async (url) => {
    const { user, organization } = await createWorkspace();
    const res = await post("/monitors", authHeaders(user, organization), { name: "Bad", url });
    expect(res.status).toBe(400);
    expect(res.body.responseData.errors[0].field).toBe("url");
    expect(await Monitor.count()).toBe(0);
  });

  it.each([
    [{ intervalSeconds: 45 }, "intervalSeconds"],
    [{ timeoutMs: 100 }, "timeoutMs"],
    [{ timeoutMs: 60000 }, "timeoutMs"],
    [{ method: "TRACE" }, "method"],
    [{ expectedStatusCodes: [] }, "expectedStatusCodes"],
    [{ expectedStatusCodes: [99] }, "expectedStatusCodes.0"],
    [{ method: "GET", requestBody: "{}" }, "requestBody"],
    [{ method: "HEAD", expectedContent: "ok" }, "expectedContent"],
    [{ headers: [{ name: "Host", value: "evil.test" }] }, "headers.0.name"],
    [{ headers: [{ name: "X-Test", value: "a\r\nInjected: 1" }] }, "headers.0.value"],
    [{ headers: [{ name: "X-A", value: "1" }, { name: "x-a", value: "2" }] }, "headers"],
    [{ unknownField: true }, ""],
  ])("rejects invalid input %j", async (extra, field) => {
    const { user, organization } = await createWorkspace();
    const res = await post("/monitors", authHeaders(user, organization), { name: "A", url: target, ...extra });
    expect(res.status).toBe(400);
    if (field) expect(res.body.responseData.errors.map((item) => item.field)).toContain(field);
  });

  it("rejects a duplicate name inside one organization but allows it in another", async () => {
    const first = await createWorkspace();
    const second = await createWorkspace();
    expect((await post("/monitors", authHeaders(first.user, first.organization), { name: "Site", url: target })).status).toBe(201);
    expect((await post("/monitors", authHeaders(first.user, first.organization), { name: "Site", url: target })).status).toBe(409);
    expect((await post("/monitors", authHeaders(second.user, second.organization), { name: "Site", url: target })).status).toBe(201);
  });

  it("accepts POST with a body", async () => {
    const { user, organization } = await createWorkspace();
    const res = await post("/monitors", authHeaders(user, organization), {
      name: "Post",
      url: target,
      method: "POST",
      requestBody: '{"ping":true}',
      expectedStatusCodes: [200, 201],
    });
    expect(res.status).toBe(201);
    expect(res.body.responseData.monitor.requestBody).toBe('{"ping":true}');
  });
});

describe("roles", () => {
  it("lets writers create and update, and blocks viewers", async () => {
    const owner = await createWorkspace();
    const viewer = await createUser();
    const member = await createUser();
    await addMember(owner.organization, viewer, "viewer");
    await addMember(owner.organization, member, "member");

    expect((await post("/monitors", authHeaders(viewer, owner.organization), { name: "V", url: target })).status).toBe(403);
    const created = await post("/monitors", authHeaders(member, owner.organization), { name: "M", url: target });
    expect(created.status).toBe(201);

    const id = created.body.responseData.monitor.id;
    expect((await patch(`/monitors/${id}`, authHeaders(viewer, owner.organization), { name: "X" })).status).toBe(403);
    expect((await patch(`/monitors/${id}`, authHeaders(member, owner.organization), { name: "Renamed" })).status).toBe(200);
    expect((await get(`/monitors/${id}`, authHeaders(viewer, owner.organization))).status).toBe(200);
  });

  it("only owners and admins can delete", async () => {
    const owner = await createWorkspace();
    const member = await createUser();
    const admin = await createUser();
    await addMember(owner.organization, member, "member");
    await addMember(owner.organization, admin, "admin");
    const monitor = await createMonitor(owner.organization);

    expect((await del(`/monitors/${monitor.id}`, authHeaders(member, owner.organization))).status).toBe(403);
    expect(await Monitor.count()).toBe(1);
    expect((await del(`/monitors/${monitor.id}`, authHeaders(admin, owner.organization))).status).toBe(200);
    expect(await Monitor.count()).toBe(0);
  });

  it("requires authentication and an organization header", async () => {
    const { user, organization } = await createWorkspace();
    expect((await get("/monitors", {})).status).toBe(401);
    expect((await get("/monitors", authHeaders(user))).status).toBe(400);
    expect((await get("/monitors", authHeaders(user, organization))).status).toBe(200);
  });
});

describe("organization isolation", () => {
  it("never exposes or modifies monitors of another organization", async () => {
    const mine = await createWorkspace();
    const theirs = await createWorkspace();
    const secret = await createMonitor(theirs.organization, { name: "Theirs" });
    const headers = authHeaders(mine.user, mine.organization);

    expect((await get(`/monitors/${secret.id}`, headers)).status).toBe(404);
    expect((await patch(`/monitors/${secret.id}`, headers, { name: "Hijacked" })).status).toBe(404);
    expect((await del(`/monitors/${secret.id}`, headers)).status).toBe(404);
    expect((await post(`/monitors/${secret.id}/pause`, headers, {})).status).toBe(404);
    expect((await post(`/monitors/${secret.id}/resume`, headers, {})).status).toBe(404);
    expect((await post(`/monitors/${secret.id}/check`, headers, {})).status).toBe(404);
    expect((await get(`/monitors/${secret.id}/results`, headers)).status).toBe(404);

    const list = await get("/monitors", headers);
    expect(list.body.responseData.items).toEqual([]);

    await secret.reload();
    expect(secret.name).toBe("Theirs");
    expect(secret.isPaused).toBe(false);
  });

  it("rejects a valid token that is not a member of the requested organization", async () => {
    const mine = await createWorkspace();
    const theirs = await createWorkspace();
    const res = await get("/monitors", authHeaders(mine.user, theirs.organization));
    expect(res.status).toBe(403);
  });
});

describe("updating, pausing and listing", () => {
  it("resets status counters when the target changes", async () => {
    const { user, organization } = await createWorkspace();
    const monitor = await createMonitor(organization, { status: "down", consecutiveFailures: 5 });
    const res = await patch(`/monitors/${monitor.id}`, authHeaders(user, organization), { url: "https://93.184.216.35/" });
    expect(res.status).toBe(200);
    expect(res.body.responseData.monitor).toMatchObject({ status: "unknown", consecutiveFailures: 0 });
  });

  it("keeps status when only the name changes", async () => {
    const { user, organization } = await createWorkspace();
    const monitor = await createMonitor(organization, { status: "up" });
    const res = await patch(`/monitors/${monitor.id}`, authHeaders(user, organization), { name: "Fresh name" });
    expect(res.body.responseData.monitor).toMatchObject({ name: "Fresh name", status: "up" });
  });

  it("replaces headers only when headers are sent", async () => {
    const { user, organization } = await createWorkspace();
    const monitor = await createMonitor(organization, { headers: [{ name: "X-Old", value: "1" }] });
    const headers = authHeaders(user, organization);

    await patch(`/monitors/${monitor.id}`, headers, { name: "Other" });
    expect(await MonitorHeader.count()).toBe(1);

    const res = await patch(`/monitors/${monitor.id}`, headers, { headers: [{ name: "X-New", value: "2" }] });
    expect(res.body.responseData.monitor.headers).toEqual([{ name: "X-New" }]);
    expect(await MonitorHeader.count()).toBe(1);
  });

  it("refuses to point an existing monitor at a private address", async () => {
    const { user, organization } = await createWorkspace();
    const monitor = await createMonitor(organization);
    const res = await patch(`/monitors/${monitor.id}`, authHeaders(user, organization), { url: "http://192.168.0.1/" });
    expect(res.status).toBe(400);
    expect((await monitor.reload()).url).toBe("https://example.com");
  });

  it("pauses and resumes", async () => {
    const { user, organization } = await createWorkspace();
    const monitor = await createMonitor(organization, { nextCheckAt: new Date(Date.now() + 3600000) });
    const headers = authHeaders(user, organization);

    const paused = await post(`/monitors/${monitor.id}/pause`, headers, {});
    expect(paused.body.responseData.monitor.isPaused).toBe(true);

    const resumed = await post(`/monitors/${monitor.id}/resume`, headers, {});
    expect(resumed.body.responseData.monitor.isPaused).toBe(false);
    expect(new Date(resumed.body.responseData.monitor.nextCheckAt).getTime()).toBeLessThanOrEqual(Date.now() + 1000);
  });

  it("filters by search text, status and paused, and paginates", async () => {
    const { user, organization } = await createWorkspace();
    await createMonitor(organization, { name: "Payments API", url: "https://pay.example.net", status: "up" });
    await createMonitor(organization, { name: "Search", url: "https://search.example.net", status: "down" });
    await createMonitor(organization, { name: "Docs", url: "https://docs.example.net", isPaused: true });
    const headers = authHeaders(user, organization);

    const search = await get("/monitors?search=pay", headers);
    expect(search.body.responseData.items.map((item) => item.name)).toEqual(["Payments API"]);

    const percent = await get("/monitors?search=%25", headers);
    expect(percent.body.responseData.items).toEqual([]);

    const down = await get("/monitors?status=down", headers);
    expect(down.body.responseData.items.map((item) => item.name)).toEqual(["Search"]);

    const paused = await get("/monitors?paused=true", headers);
    expect(paused.body.responseData.items.map((item) => item.name)).toEqual(["Docs"]);

    const page = await get("/monitors?limit=2&page=2", headers);
    expect(page.body.responseData.items).toHaveLength(1);
    expect(page.body.responseData.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });
});

describe("test and manual checks", () => {
  it("reports a blocked destination as a failed result without calling the target", async () => {
    const { user, organization } = await createWorkspace();
    const res = await post("/monitors/test", authHeaders(user, organization), { url: "http://127.0.0.1:8080/" });
    expect(res.status).toBe(200);
    expect(res.body.responseData.result).toMatchObject({ isSuccess: false, errorCode: "BLOCKED_DESTINATION" });
    expect(JSON.stringify(res.body)).not.toContain("127.0.0.1");
  });

  it("does not let viewers run test checks", async () => {
    const owner = await createWorkspace();
    const viewer = await createUser();
    await addMember(owner.organization, viewer, "viewer");
    const res = await post("/monitors/test", authHeaders(viewer, owner.organization), { url: target });
    expect(res.status).toBe(403);
  });

  it("saves a manual check result without changing monitor state", async () => {
    const { user, organization } = await createWorkspace();
    const monitor = await createMonitor(organization, { url: "http://93.184.216.34/", timeoutMs: 1000, status: "up" });
    const res = await post(`/monitors/${monitor.id}/check`, authHeaders(user, organization), {});

    expect(res.status).toBe(200);
    expect(res.body.responseData.result).toMatchObject({ trigger: "manual", monitorId: monitor.id });
    expect(await MonitoringResult.count({ where: { trigger: "manual" } })).toBe(1);

    await monitor.reload();
    expect(monitor.status).toBe("up");
    expect(monitor.consecutiveFailures).toBe(0);
  });

  it("lists results with filters and pagination", async () => {
    const { user, organization } = await createWorkspace();
    const monitor = await createMonitor(organization);
    const base = Date.now() - 3600000;
    await MonitoringResult.bulkCreate(
      Array.from({ length: 5 }, (_, index) => ({
        monitorId: monitor.id,
        organizationId: organization.id,
        isSuccess: index % 2 === 0,
        statusCode: index % 2 === 0 ? 200 : 500,
        responseTimeMs: 100 + index,
        checkedAt: new Date(base + index * 60000),
      })),
    );
    const headers = authHeaders(user, organization);

    const all = await get(`/monitors/${monitor.id}/results?limit=2`, headers);
    expect(all.body.responseData.pagination.total).toBe(5);
    expect(all.body.responseData.items[0].responseTimeMs).toBe(104);

    const failed = await get(`/monitors/${monitor.id}/results?success=false`, headers);
    expect(failed.body.responseData.items.map((item) => item.isSuccess)).toEqual([false, false]);

    const from = new Date(base + 2 * 60000).toISOString();
    const ranged = await get(`/monitors/${monitor.id}/results?from=${from}`, headers);
    expect(ranged.body.responseData.pagination.total).toBe(3);

    expect((await get(`/monitors/${monitor.id}/results?from=2026-02-01&to=2026-01-01`, headers)).status).toBe(400);
  });
});
