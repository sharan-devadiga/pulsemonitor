import { describe, it, expect, beforeEach, afterAll } from "vitest";
import http from "node:http";
import { sequelize } from "../src/helper/database.js";
import { closeRedis } from "../src/helper/redis.js";
import { closeQueues } from "../src/queues/index.js";
import { recordCheckResult, resolveIncidentManually, acknowledgeIncident } from "../src/services/incidentService.js";
import { claimDueMonitors, runSchedulerTick } from "../src/services/schedulerService.js";
import { processCheckJob } from "../src/services/checkRunner.js";
import { Incident, Monitor, MonitoringResult, NotificationLog } from "../src/model/index.js";
import { resetDatabase, resetRedis } from "./helpers.js";
import { addMember, createMonitor, createUser, createWorkspace } from "./factories.js";

const ok = () => ({ isSuccess: true, statusCode: 200, responseTimeMs: 120, errorCode: null, errorMessage: null });
const bad = () => ({ isSuccess: false, statusCode: 503, responseTimeMs: 80, errorCode: "STATUS_MISMATCH", errorMessage: "Unexpected status code 503" });

const setup = async (orgOverrides = {}) => {
  const { owner, organization } = await createWorkspace();
  if (Object.keys(orgOverrides).length) await organization.update(orgOverrides);
  const monitor = await createMonitor(organization, { intervalSeconds: 300 });
  return { owner, organization, monitor };
};

const feed = async (monitor, results) => {
  const outcomes = [];
  for (const result of results) {
    outcomes.push(await recordCheckResult({ monitorId: monitor.id, result }));
  }
  return outcomes;
};

beforeEach(async () => {
  await resetDatabase();
  await resetRedis();
});

afterAll(async () => {
  await closeQueues();
  await closeRedis();
  await sequelize.close();
});

describe("failure and recovery thresholds", () => {
  it("opens an incident only after the failure threshold", async () => {
    const { monitor } = await setup();
    await feed(monitor, [ok(), bad(), bad()]);

    expect(await Incident.count()).toBe(0);
    expect((await monitor.reload()).status).toBe("up");

    const [third] = await feed(monitor, [bad()]);
    expect(third.opened).toBe(true);
    expect((await monitor.reload()).status).toBe("down");
    expect(await Incident.count()).toBe(1);
  });

  it("a success in between resets the failure count", async () => {
    const { monitor } = await setup();
    await feed(monitor, [bad(), bad(), ok(), bad(), bad()]);
    expect(await Incident.count()).toBe(0);
    expect((await monitor.reload()).consecutiveFailures).toBe(2);
  });

  it("resolves only after the recovery threshold and records the resolution", async () => {
    const { monitor } = await setup();
    await feed(monitor, [bad(), bad(), bad()]);
    await feed(monitor, [ok()]);

    let incident = await Incident.findOne();
    expect(incident.status).toBe("open");
    expect((await monitor.reload()).status).toBe("down");

    const [recovered] = await feed(monitor, [ok()]);
    expect(recovered.recovered).toBe(true);

    incident = await Incident.findOne();
    expect(incident.status).toBe("resolved");
    expect(incident.resolutionType).toBe("auto");
    expect(incident.resolvedAt).toBeInstanceOf(Date);
    expect((await monitor.reload()).status).toBe("up");
  });

  it("honors thresholds configured on the organization", async () => {
    const { monitor } = await setup({ failureThreshold: 1, recoveryThreshold: 1 });
    await feed(monitor, [bad()]);
    expect(await Incident.count()).toBe(1);
    await feed(monitor, [ok()]);
    expect((await Incident.findOne()).status).toBe("resolved");
  });

  it("opens a fresh incident for a later outage", async () => {
    const { monitor } = await setup();
    await feed(monitor, [bad(), bad(), bad(), ok(), ok(), bad(), bad(), bad()]);
    const incidents = await Incident.findAll({ order: [["startedAt", "ASC"]] });
    expect(incidents).toHaveLength(2);
    expect(incidents.map((item) => item.status)).toEqual(["resolved", "open"]);
  });

  it("first success moves an unknown monitor to up without an incident", async () => {
    const { monitor } = await setup();
    await feed(monitor, [ok()]);
    expect((await monitor.reload()).status).toBe("up");
    expect(await Incident.count()).toBe(0);
  });
});

describe("incident consistency", () => {
  it("creates exactly one incident when many failing results are processed at once", async () => {
    const { monitor } = await setup();
    await Promise.all(Array.from({ length: 10 }, () => recordCheckResult({ monitorId: monitor.id, result: bad() })));

    expect(await Incident.count()).toBe(1);
    const incident = await Incident.findOne();
    expect(incident.failedChecks).toBe(8);

    const linked = await MonitoringResult.count({ where: { incidentId: incident.id } });
    expect(linked).toBe(8);
    expect(await MonitoringResult.count()).toBe(10);
    expect((await monitor.reload()).consecutiveFailures).toBe(10);
  });

  it("the database refuses a second unresolved incident for one monitor", async () => {
    const { organization, monitor } = await setup();
    const make = () =>
      Incident.create({ organizationId: organization.id, monitorId: monitor.id, title: "x", startedAt: new Date() });
    await make();
    await expect(make()).rejects.toThrow();
  });

  it("links failed results and the recovering result to the incident", async () => {
    const { monitor } = await setup();
    await feed(monitor, [ok(), bad(), bad(), bad(), bad(), ok(), ok(), ok()]);
    const incident = await Incident.findOne();
    const results = await MonitoringResult.findAll({ order: [["id", "ASC"]] });
    const linkedFlags = results.map((item) => item.incidentId === incident.id);
    expect(linkedFlags).toEqual([false, false, false, true, true, true, true, false]);
  });

  it("creates alert logs once per recipient when the incident opens and when it resolves", async () => {
    const { organization, monitor } = await setup();
    const second = await createUser();
    await addMember(organization, second, "admin");

    await feed(monitor, [bad(), bad(), bad(), bad(), bad()]);
    let logs = await NotificationLog.findAll({ where: { eventType: "monitor_down" } });
    expect(logs).toHaveLength(2);

    await feed(monitor, [ok(), ok()]);
    logs = await NotificationLog.findAll({ where: { eventType: "monitor_recovered" } });
    expect(logs).toHaveLength(2);
    expect(new Set(logs.map((log) => log.dedupeKey)).size).toBe(2);
  });

  it("manual checks store a result but never change status, counters or incidents", async () => {
    const { monitor } = await setup();
    await feed(monitor, [ok()]);
    for (let index = 0; index < 5; index += 1) {
      await recordCheckResult({ monitorId: monitor.id, result: bad(), trigger: "manual" });
    }
    await monitor.reload();
    expect(monitor.status).toBe("up");
    expect(monitor.consecutiveFailures).toBe(0);
    expect(await Incident.count()).toBe(0);
    expect(await MonitoringResult.count({ where: { trigger: "manual" } })).toBe(5);
  });

  it("schedules a quick confirmation check after the first failure", async () => {
    const { monitor } = await setup();
    await feed(monitor, [ok()]);
    const before = Date.now();
    await feed(monitor, [bad()]);
    await monitor.reload();
    const delay = monitor.nextCheckAt.getTime() - before;
    expect(delay).toBeGreaterThan(20000);
    expect(delay).toBeLessThan(40000);
  });

  it("schedules the next check at the configured interval after a success", async () => {
    const { monitor } = await setup();
    const before = Date.now();
    await feed(monitor, [ok()]);
    await monitor.reload();
    const delay = monitor.nextCheckAt.getTime() - before;
    expect(delay).toBeGreaterThan(295000);
    expect(delay).toBeLessThan(305000);
  });
});

describe("manual incident handling", () => {
  it("acknowledges once and rejects a second acknowledgement", async () => {
    const { owner, organization, monitor } = await setup();
    await feed(monitor, [bad(), bad(), bad()]);
    const incident = await Incident.findOne();

    const updated = await acknowledgeIncident({ organizationId: organization.id, id: incident.id, userId: owner.id });
    expect(updated.status).toBe("investigating");
    expect(updated.acknowledgedAt).toBeInstanceOf(Date);

    await expect(
      acknowledgeIncident({ organizationId: organization.id, id: incident.id, userId: owner.id }),
    ).rejects.toMatchObject({ response: { code: 409 } });
  });

  it("resolves manually, sends one resolved notification and opens a new incident on later failures", async () => {
    const { owner, organization, monitor } = await setup();
    await feed(monitor, [bad(), bad(), bad()]);
    const incident = await Incident.findOne();

    const resolved = await resolveIncidentManually({
      organizationId: organization.id,
      id: incident.id,
      userId: owner.id,
      note: "Restarted the service",
    });
    expect(resolved.status).toBe("resolved");
    expect(resolved.resolutionType).toBe("manual");
    expect(resolved.resolvedBy).toBe(owner.id);
    expect(await NotificationLog.count({ where: { eventType: "incident_resolved" } })).toBe(1);

    await expect(
      resolveIncidentManually({ organizationId: organization.id, id: incident.id, userId: owner.id }),
    ).rejects.toMatchObject({ response: { code: 409 } });

    await feed(monitor, [bad(), bad()]);
    expect(await Incident.count()).toBe(1);
    await feed(monitor, [bad()]);
    expect(await Incident.count()).toBe(2);
  });

  it("cannot touch an incident of another organization", async () => {
    const mine = await setup();
    await feed(mine.monitor, [bad(), bad(), bad()]);
    const incident = await Incident.findOne();
    const other = await createWorkspace();

    await expect(
      resolveIncidentManually({ organizationId: other.organization.id, id: incident.id, userId: other.owner.id }),
    ).rejects.toMatchObject({ response: { code: 404 } });
  });
});

describe("scheduler claims and recovery", () => {
  it("two simultaneous ticks never claim the same monitor", async () => {
    const { organization } = await createWorkspace();
    for (let index = 0; index < 30; index += 1) await createMonitor(organization);

    const [first, second] = await Promise.all([claimDueMonitors({ limit: 20 }), claimDueMonitors({ limit: 20 })]);
    const ids = [...first, ...second].map((claim) => claim.monitorId);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(30);
  });

  it("does not claim paused, not yet due or already leased monitors", async () => {
    const { organization } = await createWorkspace();
    const due = await createMonitor(organization);
    await createMonitor(organization, { isPaused: true });
    await createMonitor(organization, { nextCheckAt: new Date(Date.now() + 3600000) });
    const [claim] = await claimDueMonitors({});
    expect(claim.monitorId).toBe(due.id);
    expect(await claimDueMonitors({})).toHaveLength(0);
  });

  it("re-claims a monitor whose lease expired because its job was lost", async () => {
    const { organization } = await createWorkspace();
    const monitor = await createMonitor(organization);
    const [first] = await claimDueMonitors({ leaseSeconds: 60 });
    expect(await claimDueMonitors({})).toHaveLength(0);

    await Monitor.update({ claimExpiresAt: new Date(Date.now() - 1000) }, { where: { id: monitor.id } });
    const [second] = await claimDueMonitors({});

    expect(second.monitorId).toBe(monitor.id);
    expect(second.claimToken).not.toBe(first.claimToken);
  });

  it("enqueues one job per claim with a unique id", async () => {
    const { organization } = await createWorkspace();
    await createMonitor(organization);
    await createMonitor(organization);
    const claims = await runSchedulerTick();
    expect(claims).toHaveLength(2);
    const { checkQueue } = await import("../src/queues/index.js");
    const counts = await checkQueue().getJobCounts("waiting", "delayed", "active");
    expect(counts.waiting + counts.delayed + counts.active).toBe(2);
  });

  it("skips a job whose claim token is stale and leaves the monitor untouched", async () => {
    const { organization } = await createWorkspace();
    const monitor = await createMonitor(organization);
    const [claim] = await claimDueMonitors({});

    const outcome = await processCheckJob({ monitorId: monitor.id, claimToken: "stale-token" }, { allowPrivate: true });
    expect(outcome).toEqual({ skipped: true });
    expect(await MonitoringResult.count()).toBe(0);
    expect((await monitor.reload()).claimToken).toBe(claim.claimToken);
  });

  it("skips a job for a paused monitor", async () => {
    const { organization } = await createWorkspace();
    const monitor = await createMonitor(organization);
    const [claim] = await claimDueMonitors({});
    await monitor.update({ isPaused: true });
    expect(await processCheckJob(claim)).toEqual({ skipped: true });
  });
});

describe("running a claimed check end to end", () => {
  let server;
  let port;
  let status = 200;

  beforeEach(async () => {
    if (server) return;
    server = http.createServer((req, res) => {
      res.statusCode = status;
      res.end("ok");
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = server.address().port;
  });

  afterAll(() => new Promise((resolve) => (server ? server.close(resolve) : resolve())));

  it("stores the result, clears the claim and schedules the next run", async () => {
    status = 200;
    const { organization } = await createWorkspace();
    const monitor = await createMonitor(organization, { url: `http://127.0.0.1:${port}/` });
    const [claim] = await claimDueMonitors({});

    const outcome = await processCheckJob(claim, { allowPrivate: true });
    expect(outcome.result.isSuccess).toBe(true);

    await monitor.reload();
    expect(monitor.claimToken).toBeNull();
    expect(monitor.claimExpiresAt).toBeNull();
    expect(monitor.status).toBe("up");
    expect(monitor.lastCheckedAt).toBeInstanceOf(Date);
    expect(monitor.nextCheckAt.getTime()).toBeGreaterThan(Date.now() + 290000);
    expect(await claimDueMonitors({})).toHaveLength(0);
  });

  it("walks a monitor through an outage and back using real requests", async () => {
    const { organization } = await createWorkspace();
    const monitor = await createMonitor(organization, { url: `http://127.0.0.1:${port}/`, intervalSeconds: 60 });

    const run = async () => {
      await monitor.update({ nextCheckAt: new Date(Date.now() - 1000) });
      const [claim] = await claimDueMonitors({});
      return processCheckJob(claim, { allowPrivate: true });
    };

    status = 200;
    await run();
    status = 500;
    await run();
    await run();
    const third = await run();
    expect(third.opened).toBe(true);

    status = 200;
    await run();
    const last = await run();
    expect(last.recovered).toBe(true);
    expect((await Incident.findOne()).status).toBe("resolved");
    expect(await MonitoringResult.count()).toBe(6);
  });
});
