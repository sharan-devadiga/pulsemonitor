import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { sequelize } from "../src/helper/database.js";
import { closeRedis } from "../src/helper/redis.js";
import { MonitoringResult, Incident } from "../src/model/index.js";
import { resetDatabase } from "./helpers.js";
import {
  authHeaders,
  createMonitor,
  createOrganization,
  createUser,
  createWorkspace,
} from "./factories.js";

const app = createApp();
afterAll(async () => {
  await closeRedis();
  await sequelize.close();
});

const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60 * 1000);

const seed = (monitor, rows) =>
  MonitoringResult.bulkCreate(
    rows.map((row) => ({
      monitorId: monitor.id,
      organizationId: monitor.organizationId,
      isSuccess: true,
      statusCode: 200,
      trigger: "scheduled",
      ...row,
    })),
  );

describe("monitor analytics", () => {
  let workspace;
  let monitor;

  beforeEach(async () => {
    await resetDatabase();
    workspace = await createWorkspace();
    monitor = await createMonitor(workspace.organization);
  });

  const get = (id, query = "") =>
    request(app)
      .get(`/api/v1/monitors/${id}/analytics${query}`)
      .set(authHeaders(workspace.user, workspace.organization));

  it("calculates uptime and response times from successful checks only", async () => {
    await seed(monitor, [
      { responseTimeMs: 100, checkedAt: minutesAgo(50) },
      { responseTimeMs: 200, checkedAt: minutesAgo(40) },
      { responseTimeMs: 300, checkedAt: minutesAgo(30) },
      { isSuccess: false, statusCode: null, responseTimeMs: 10000, errorCode: "TIMEOUT", checkedAt: minutesAgo(20) },
    ]);

    const res = await get(monitor.id, "?period=24h");

    expect(res.status).toBe(200);
    const data = res.body.responseData;
    expect(data.totalChecks).toBe(4);
    expect(data.successfulChecks).toBe(3);
    expect(data.failedChecks).toBe(1);
    expect(data.uptimePercentage).toBe(75);
    expect(data.averageResponseTimeMs).toBe(200);
    expect(data.minResponseTimeMs).toBe(100);
    expect(data.maxResponseTimeMs).toBe(300);
  });

  it("returns null uptime and empty series when there are no checks", async () => {
    const res = await get(monitor.id, "?period=24h");

    expect(res.status).toBe(200);
    expect(res.body.responseData.totalChecks).toBe(0);
    expect(res.body.responseData.uptimePercentage).toBeNull();
    expect(res.body.responseData.averageResponseTimeMs).toBeNull();
    expect(res.body.responseData.series).toEqual([]);
  });

  it("excludes manual checks", async () => {
    await seed(monitor, [
      { responseTimeMs: 100, checkedAt: minutesAgo(10) },
      { isSuccess: false, statusCode: 500, trigger: "manual", checkedAt: minutesAgo(5) },
      { responseTimeMs: 9000, trigger: "manual", checkedAt: minutesAgo(4) },
    ]);

    const data = (await get(monitor.id, "?period=24h")).body.responseData;

    expect(data.totalChecks).toBe(1);
    expect(data.uptimePercentage).toBe(100);
    expect(data.maxResponseTimeMs).toBe(100);
  });

  it("respects the selected period", async () => {
    await seed(monitor, [
      { responseTimeMs: 100, checkedAt: minutesAgo(60) },
      { isSuccess: false, statusCode: 500, checkedAt: minutesAgo(60 * 48) },
    ]);

    const day = (await get(monitor.id, "?period=24h")).body.responseData;
    const week = (await get(monitor.id, "?period=7d")).body.responseData;

    expect(day.totalChecks).toBe(1);
    expect(week.totalChecks).toBe(2);
    expect(week.uptimePercentage).toBe(50);
  });

  it("supports a custom date range", async () => {
    await seed(monitor, [
      { responseTimeMs: 100, checkedAt: new Date("2026-03-10T10:00:00Z") },
      { isSuccess: false, statusCode: 500, checkedAt: new Date("2026-03-12T10:00:00Z") },
      { responseTimeMs: 100, checkedAt: new Date("2026-03-20T10:00:00Z") },
    ]);

    const res = await get(monitor.id, "?from=2026-03-09T00:00:00Z&to=2026-03-13T00:00:00Z");

    expect(res.status).toBe(200);
    expect(res.body.responseData.totalChecks).toBe(2);
    expect(res.body.responseData.uptimePercentage).toBe(50);
    expect(res.body.responseData.period.from).toBe("2026-03-09T00:00:00.000Z");
  });

  it("groups results into hourly buckets for a week", async () => {
    const hourStart = new Date(Math.floor(Date.now() / 3600000) * 3600000 - 3 * 3600000);
    await seed(monitor, [
      { responseTimeMs: 100, checkedAt: new Date(hourStart.getTime() + 60000) },
      { responseTimeMs: 300, checkedAt: new Date(hourStart.getTime() + 120000) },
      { isSuccess: false, statusCode: 500, checkedAt: new Date(hourStart.getTime() + 180000) },
      { responseTimeMs: 50, checkedAt: new Date(hourStart.getTime() + 3600000 + 60000) },
    ]);

    const { series } = (await get(monitor.id, "?period=7d")).body.responseData;

    expect(series).toHaveLength(2);
    expect(series[0]).toEqual({
      bucket: hourStart.toISOString(),
      totalChecks: 3,
      successfulChecks: 2,
      uptimePercentage: 66.67,
      averageResponseTimeMs: 200,
    });
    expect(series[1].totalChecks).toBe(1);
    expect(series[1].uptimePercentage).toBe(100);
  });

  it("rejects invalid ranges", async () => {
    const cases = [
      "?period=1y",
      "?from=2026-03-01T00:00:00Z",
      "?from=2026-03-10T00:00:00Z&to=2026-03-01T00:00:00Z",
      "?from=2026-01-01T00:00:00Z&to=2026-06-01T00:00:00Z",
      "?period=24h&from=2026-03-01T00:00:00Z&to=2026-03-02T00:00:00Z",
      "?from=nonsense&to=2026-03-02T00:00:00Z",
    ];
    for (const query of cases) {
      const res = await get(monitor.id, query);
      expect(res.status, query).toBe(400);
    }
  });

  it("returns 404 for a monitor of another organization", async () => {
    const otherOwner = await createUser();
    const otherOrg = await createOrganization(otherOwner);
    const foreign = await createMonitor(otherOrg);
    await seed(foreign, [{ responseTimeMs: 100, checkedAt: minutesAgo(5) }]);

    const res = await get(foreign.id, "?period=24h");

    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain(foreign.name);
  });

  it("returns 403 when the user is not a member of the organization header", async () => {
    const outsider = await createUser();

    const res = await request(app)
      .get(`/api/v1/monitors/${monitor.id}/analytics`)
      .set(authHeaders(outsider, workspace.organization));

    expect(res.status).toBe(403);
  });

  it("allows viewers to read analytics", async () => {
    const viewer = await createWorkspace("viewer");
    const viewerMonitor = await createMonitor(viewer.organization);

    const res = await request(app)
      .get(`/api/v1/monitors/${viewerMonitor.id}/analytics`)
      .set(authHeaders(viewer.user, viewer.organization));

    expect(res.status).toBe(200);
  });

  it("requires authentication", async () => {
    const res = await request(app).get(`/api/v1/monitors/${monitor.id}/analytics`);
    expect(res.status).toBe(401);
  });
});

describe("organization dashboard", () => {
  let workspace;

  beforeEach(async () => {
    await resetDatabase();
    workspace = await createWorkspace();
  });

  const dashboard = (user, organization, query = "?period=24h") =>
    request(app).get(`/api/v1/analytics/dashboard${query}`).set(authHeaders(user, organization));

  it("summarizes monitors, checks, incidents and slow monitors from stored data", async () => {
    const { organization, user } = workspace;
    const fast = await createMonitor(organization, { name: "Fast", status: "up" });
    const slow = await createMonitor(organization, { name: "Slow", status: "up" });
    const broken = await createMonitor(organization, { name: "Broken", status: "down" });
    await createMonitor(organization, { name: "Paused", status: "up", isPaused: true });
    await createMonitor(organization, { name: "Fresh" });

    await seed(fast, [
      { responseTimeMs: 100, checkedAt: minutesAgo(10) },
      { responseTimeMs: 140, checkedAt: minutesAgo(9) },
    ]);
    await seed(slow, [{ responseTimeMs: 900, checkedAt: minutesAgo(10) }]);
    await seed(broken, [
      { isSuccess: false, statusCode: 500, errorCode: "STATUS_MISMATCH", checkedAt: minutesAgo(8) },
    ]);

    const incident = await Incident.create({
      organizationId: organization.id,
      monitorId: broken.id,
      title: "Broken is down",
      startedAt: minutesAgo(8),
      lastErrorCode: "STATUS_MISMATCH",
      failedChecks: 3,
    });

    const res = await dashboard(user, organization);

    expect(res.status).toBe(200);
    const data = res.body.responseData;
    expect(data.monitors).toEqual({ total: 5, up: 2, down: 1, paused: 1, unknown: 1 });
    expect(data.openIncidents).toBe(1);
    expect(data.checks).toEqual({ total: 4, successful: 3, failed: 1 });
    expect(data.uptimePercentage).toBe(75);
    expect(data.averageResponseTimeMs).toBe(380);
    expect(data.slowestMonitors.map((item) => item.name)).toEqual(["Slow", "Fast"]);
    expect(data.slowestMonitors[0].averageResponseTimeMs).toBe(900);
    expect(data.recentIncidents).toHaveLength(1);
    expect(data.recentIncidents[0]).toMatchObject({
      id: incident.id,
      monitorName: "Broken",
      status: "open",
      lastErrorCode: "STATUS_MISMATCH",
      failedChecks: 3,
      resolvedAt: null,
      acknowledgedBy: null,
    });
    expect(data.recentIncidents[0].durationSeconds).toBeGreaterThanOrEqual(8 * 60 - 5);
  });

  it("does not count other organizations' data", async () => {
    const { organization, user } = workspace;
    const mine = await createMonitor(organization, { name: "Mine" });
    await seed(mine, [{ responseTimeMs: 100, checkedAt: minutesAgo(5) }]);

    const otherOwner = await createUser();
    const otherOrg = await createOrganization(otherOwner);
    const theirs = await createMonitor(otherOrg, { name: "Theirs", status: "down" });
    await seed(theirs, [
      { isSuccess: false, statusCode: 500, checkedAt: minutesAgo(5) },
      { isSuccess: false, statusCode: 500, checkedAt: minutesAgo(4) },
    ]);
    await Incident.create({
      organizationId: otherOrg.id,
      monitorId: theirs.id,
      title: "Theirs is down",
      startedAt: minutesAgo(4),
    });

    const data = (await dashboard(user, organization)).body.responseData;

    expect(data.monitors.total).toBe(1);
    expect(data.checks).toEqual({ total: 1, successful: 1, failed: 0 });
    expect(data.openIncidents).toBe(0);
    expect(data.recentIncidents).toEqual([]);
    expect(data.slowestMonitors.map((item) => item.name)).toEqual(["Mine"]);
  });

  it("returns empty values for an organization without monitors", async () => {
    const data = (await dashboard(workspace.user, workspace.organization)).body.responseData;

    expect(data.monitors).toEqual({ total: 0, up: 0, down: 0, paused: 0, unknown: 0 });
    expect(data.uptimePercentage).toBeNull();
    expect(data.averageResponseTimeMs).toBeNull();
    expect(data.slowestMonitors).toEqual([]);
  });

  it("includes who acknowledged and resolved an incident", async () => {
    const { organization, user } = workspace;
    const monitor = await createMonitor(organization);
    await Incident.create({
      organizationId: organization.id,
      monitorId: monitor.id,
      title: "Down",
      status: "resolved",
      startedAt: minutesAgo(30),
      resolvedAt: minutesAgo(10),
      resolutionType: "manual",
      resolutionNote: "Restarted",
      acknowledgedBy: user.id,
      resolvedBy: user.id,
    });

    const [item] = (await dashboard(user, organization)).body.responseData.recentIncidents;

    expect(item.durationSeconds).toBe(20 * 60);
    expect(item.resolutionType).toBe("manual");
    expect(item.acknowledgedBy).toEqual({ id: user.id, name: user.name });
    expect(item.resolvedBy).toEqual({ id: user.id, name: user.name });
  });

  it("requires the organization header and membership", async () => {
    const outsider = await createUser();

    const missing = await request(app)
      .get("/api/v1/analytics/dashboard")
      .set({ Authorization: authHeaders(outsider)["Authorization"] });
    const foreign = await dashboard(outsider, workspace.organization);

    expect(missing.status).toBe(400);
    expect(foreign.status).toBe(403);
  });

  it("uses an index for the organization time range query", async () => {
    const monitor = await createMonitor(workspace.organization);
    await seed(monitor, [{ responseTimeMs: 100, checkedAt: minutesAgo(5) }]);
    const plan = await sequelize.transaction(async (transaction) => {
      await sequelize.query("SET LOCAL enable_seqscan = off", { transaction });
      return sequelize.query(
        `EXPLAIN SELECT COUNT(*) FROM monitoring_results
         WHERE organization_id = :id AND trigger = 'scheduled' AND checked_at >= NOW() - INTERVAL '1 day'`,
        { replacements: { id: workspace.organization.id }, type: "SELECT", transaction },
      );
    });
    expect(JSON.stringify(plan)).toContain("monitoring_results_org_time_idx");
  });
});
