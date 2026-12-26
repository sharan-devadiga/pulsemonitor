import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { sequelize } from "../src/helper/database.js";
import { closeRedis } from "../src/helper/redis.js";
import { mailer } from "../src/helper/mailer.js";
import { sha256 } from "../src/helper/crypto.js";
import { Invitation, Monitor, Organization, OrganizationMember, User } from "../src/model/index.js";
import { resetDatabase, resetRedis } from "./helpers.js";
import { addMember, authHeaders, createMonitor, createOrganization, createUser, createWorkspace } from "./factories.js";
import { bearer, extractToken, registerUser } from "./authHelpers.js";

const app = createApp();
let mailSpy;

const call = (method, path, headers = {}, body) => {
  const req = request(app)[method](`/api/v1${path}`).set(headers);
  return body === undefined ? req : req.send(body);
};

const team = async () => {
  const owner = await createUser();
  const organization = await createOrganization(owner, { name: "Team" });
  const admin = await createUser();
  const member = await createUser();
  const viewer = await createUser();
  await addMember(organization, admin, "admin");
  await addMember(organization, member, "member");
  await addMember(organization, viewer, "viewer");
  return { owner, admin, member, viewer, organization };
};

const roleOf = async (organization, user) =>
  (await OrganizationMember.findOne({ where: { organizationId: organization.id, userId: user.id } }))?.role;

beforeEach(async () => {
  await resetDatabase();
  await resetRedis();
  mailSpy = vi.spyOn(mailer, "sendMail").mockResolvedValue({});
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await closeRedis();
  await sequelize.close();
});

describe("organizations", () => {
  it("creates an organization with the creator as owner and lists it", async () => {
    const user = await createUser();
    const res = await call("post", "/organizations", authHeaders(user), { name: "  Acme Inc  " });
    expect(res.status).toBe(201);
    expect(res.body.responseData.organization).toMatchObject({ name: "Acme Inc", isPersonal: false, role: "owner" });

    const list = await call("get", "/organizations", authHeaders(user));
    expect(list.body.responseData.organizations.map((item) => item.name)).toEqual(["Acme Inc"]);
  });

  it("lists only the organizations the user belongs to", async () => {
    const one = await createWorkspace();
    await createWorkspace();
    const list = await call("get", "/organizations", authHeaders(one.user));
    expect(list.body.responseData.organizations).toHaveLength(1);
  });

  it("switches organization and remembers it, but not into one the user is not in", async () => {
    const one = await createWorkspace();
    const second = await createOrganization(one.user, { name: "Second" });
    const foreign = await createWorkspace();

    const res = await call("post", "/organizations/switch", authHeaders(one.user), { organizationId: second.id });
    expect(res.status).toBe(200);
    expect((await User.findByPk(one.user.id)).lastOrganizationId).toBe(second.id);

    const denied = await call("post", "/organizations/switch", authHeaders(one.user), { organizationId: foreign.organization.id });
    expect(denied.status).toBe(403);
    expect((await User.findByPk(one.user.id)).lastOrganizationId).toBe(second.id);
  });

  it("returns the current organization with settings and member count", async () => {
    const { owner, organization } = await team();
    const res = await call("get", "/organizations/current", authHeaders(owner, organization));
    expect(res.body.responseData.organization).toMatchObject({ name: "Team", failureThreshold: 3, recoveryThreshold: 2, retentionDays: 90, memberCount: 4 });
  });
});

describe("organization settings", () => {
  it("lets owners and admins update, and validates ranges", async () => {
    const { owner, admin, member, organization } = await team();

    const ok = await call("patch", "/organizations/current", authHeaders(admin, organization), { name: "Renamed", failureThreshold: 5, retentionDays: 30 });
    expect(ok.status).toBe(200);
    expect(ok.body.responseData.organization).toMatchObject({ name: "Renamed", failureThreshold: 5, retentionDays: 30 });

    expect((await call("patch", "/organizations/current", authHeaders(member, organization), { name: "Nope" })).status).toBe(403);
    expect((await call("patch", "/organizations/current", authHeaders(owner, organization), { failureThreshold: 0 })).status).toBe(400);
    expect((await call("patch", "/organizations/current", authHeaders(owner, organization), { retentionDays: 3 })).status).toBe(400);
    expect((await call("patch", "/organizations/current", authHeaders(owner, organization), { recoveryThreshold: 11 })).status).toBe(400);
  });
});

describe("member management", () => {
  it("lists members for any role", async () => {
    const { viewer, organization } = await team();
    const res = await call("get", "/organizations/current/members", authHeaders(viewer, organization));
    expect(res.status).toBe(200);
    expect(res.body.responseData.members).toHaveLength(4);
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
  });

  it("lets admins change member and viewer roles but not touch owners or grant owner", async () => {
    const { owner, admin, member, viewer, organization } = await team();
    const headers = authHeaders(admin, organization);

    expect((await call("patch", `/organizations/current/members/${viewer.id}`, headers, { role: "member" })).status).toBe(200);
    expect(await roleOf(organization, viewer)).toBe("member");

    expect((await call("patch", `/organizations/current/members/${member.id}`, headers, { role: "owner" })).status).toBe(403);
    expect((await call("patch", `/organizations/current/members/${owner.id}`, headers, { role: "viewer" })).status).toBe(403);
    expect((await call("delete", `/organizations/current/members/${owner.id}`, headers)).status).toBe(403);
    expect(await roleOf(organization, owner)).toBe("owner");
    expect(await roleOf(organization, member)).toBe("member");
  });

  it("blocks members and viewers from managing roles", async () => {
    const { member, viewer, organization } = await team();
    expect((await call("patch", `/organizations/current/members/${viewer.id}`, authHeaders(member, organization), { role: "admin" })).status).toBe(403);
    expect((await call("delete", `/organizations/current/members/${viewer.id}`, authHeaders(member, organization))).status).toBe(403);
  });

  it("transfers ownership: the new owner is promoted and the previous owner becomes admin", async () => {
    const { owner, admin, organization } = await team();
    const res = await call("patch", `/organizations/current/members/${admin.id}`, authHeaders(owner, organization), { role: "owner" });
    expect(res.status).toBe(200);
    expect(await roleOf(organization, admin)).toBe("owner");
    expect(await roleOf(organization, owner)).toBe("admin");
  });

  it("removes a member and revokes their access to the organization", async () => {
    const { owner, member, organization } = await team();
    expect((await call("delete", `/organizations/current/members/${member.id}`, authHeaders(owner, organization))).status).toBe(200);
    expect(await roleOf(organization, member)).toBeUndefined();
    expect((await call("get", "/monitors", authHeaders(member, organization))).status).toBe(403);
  });

  it("keeps at least one owner", async () => {
    const owner = await createUser();
    const organization = await createOrganization(owner, { name: "Solo" });
    const headers = authHeaders(owner, organization);

    expect((await call("patch", `/organizations/current/members/${owner.id}`, headers, { role: "admin" })).status).toBe(409);
    expect((await call("delete", `/organizations/current/members/${owner.id}`, headers)).status).toBe(409);
    expect((await call("post", "/organizations/current/leave", headers)).status).toBe(409);
    expect(await roleOf(organization, owner)).toBe("owner");
  });

  it("lets a member leave", async () => {
    const { member, organization } = await team();
    expect((await call("post", "/organizations/current/leave", authHeaders(member, organization))).status).toBe(200);
    expect(await roleOf(organization, member)).toBeUndefined();
  });

  it("cannot manage members of an organization the caller is not in", async () => {
    const mine = await team();
    const theirs = await team();
    const res = await call("patch", `/organizations/current/members/${theirs.member.id}`, authHeaders(mine.owner, theirs.organization), { role: "admin" });
    expect(res.status).toBe(403);
    expect(await roleOf(theirs.organization, theirs.member)).toBe("member");
  });
});

describe("invitations", () => {
  const invite = (user, organization, body) => call("post", "/organizations/current/invitations", authHeaders(user, organization), body);

  it("creates an invitation, emails a single use link and stores only the hash", async () => {
    const { admin, organization } = await team();
    const res = await invite(admin, organization, { email: "New.Person@Example.com", role: "member" });

    expect(res.status).toBe(201);
    expect(res.body.responseData.invitation).toMatchObject({ email: "new.person@example.com", role: "member", status: "pending" });
    expect(mailSpy).toHaveBeenCalledTimes(1);
    expect(mailSpy.mock.calls[0][0].to).toBe("new.person@example.com");

    const token = extractToken(mailSpy);
    const stored = await Invitation.findOne();
    expect(stored.tokenHash).toBe(sha256(token));
    expect(JSON.stringify(res.body)).not.toContain(token);
    const days = (stored.expiresAt - Date.now()) / 86400000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
  });

  it("only owners and admins can invite, and never as owner", async () => {
    const { member, viewer, admin, organization } = await team();
    expect((await invite(member, organization, { email: "a@example.com", role: "member" })).status).toBe(403);
    expect((await invite(viewer, organization, { email: "a@example.com", role: "member" })).status).toBe(403);
    expect((await invite(admin, organization, { email: "a@example.com", role: "owner" })).status).toBe(400);
    expect(await Invitation.count()).toBe(0);
  });

  it("rejects duplicate pending invitations and invitations for existing members", async () => {
    const { admin, member, organization } = await team();
    expect((await invite(admin, organization, { email: "fresh@example.com", role: "viewer" })).status).toBe(201);
    expect((await invite(admin, organization, { email: "fresh@example.com", role: "viewer" })).status).toBe(409);
    expect((await invite(admin, organization, { email: member.email, role: "viewer" })).status).toBe(409);
  });

  it("does not allow inviting people to a personal organization", async () => {
    const { accessToken, res } = await registerUser(app);
    const organizationId = res.body.responseData.organization.id;
    const result = await call("post", "/organizations/current/invitations", bearer(accessToken, organizationId), { email: "x@example.com", role: "member" });
    expect(result.status).toBe(409);
  });

  it("accepts with the matching account and creates the membership", async () => {
    const { admin, organization } = await team();
    const invitee = await createUser({ email: "invitee@example.com" });
    await invite(admin, organization, { email: invitee.email, role: "admin" });
    const token = extractToken(mailSpy);

    const res = await call("post", "/invitations/accept", authHeaders(invitee), { token });
    expect(res.status).toBe(200);
    expect(res.body.responseData.organization).toMatchObject({ id: organization.id, role: "admin" });
    expect(await roleOf(organization, invitee)).toBe("admin");

    expect((await call("post", "/invitations/accept", authHeaders(invitee), { token })).status).toBe(400);
    const listed = await call("get", "/organizations/current/invitations", authHeaders(admin, organization));
    expect(listed.body.responseData.invitations[0].status).toBe("accepted");
  });

  it("refuses an account whose email does not match", async () => {
    const { admin, organization } = await team();
    const stranger = await createUser({ email: "stranger@example.com" });
    await invite(admin, organization, { email: "invitee@example.com", role: "member" });
    const token = extractToken(mailSpy);

    const res = await call("post", "/invitations/accept", authHeaders(stranger), { token });
    expect(res.status).toBe(403);
    expect(await roleOf(organization, stranger)).toBeUndefined();
    expect((await Invitation.findOne()).acceptedAt).toBeNull();
  });

  it("rejects expired, revoked and unknown tokens", async () => {
    const { admin, organization } = await team();
    const invitee = await createUser({ email: "invitee@example.com" });

    await invite(admin, organization, { email: invitee.email, role: "member" });
    const expiredToken = extractToken(mailSpy);
    await Invitation.update({ expiresAt: new Date(Date.now() - 1000) }, { where: {} });
    expect((await call("post", "/invitations/accept", authHeaders(invitee), { token: expiredToken })).status).toBe(400);

    await Invitation.destroy({ where: {} });
    await invite(admin, organization, { email: invitee.email, role: "member" });
    const revokedToken = extractToken(mailSpy);
    const stored = await Invitation.findOne();
    expect((await call("delete", `/organizations/current/invitations/${stored.id}`, authHeaders(admin, organization))).status).toBe(200);
    expect((await call("post", "/invitations/accept", authHeaders(invitee), { token: revokedToken })).status).toBe(400);

    expect((await call("post", "/invitations/accept", authHeaders(invitee), { token: "y".repeat(40) })).status).toBe(400);
    expect(await roleOf(organization, invitee)).toBeUndefined();
  });

  it("cannot revoke or list invitations of another organization", async () => {
    const mine = await team();
    const theirs = await team();
    await invite(theirs.owner, theirs.organization, { email: "target@example.com", role: "member" });
    const stored = await Invitation.findOne();

    expect((await call("delete", `/organizations/current/invitations/${stored.id}`, authHeaders(mine.owner, mine.organization))).status).toBe(404);
    const listed = await call("get", "/organizations/current/invitations", authHeaders(mine.owner, mine.organization));
    expect(listed.body.responseData.invitations).toEqual([]);
    expect((await call("get", "/organizations/current/invitations", authHeaders(mine.member, mine.organization))).status).toBe(403);
  });
});

describe("deleting an organization", () => {
  it("requires the owner role and the exact organization name", async () => {
    const { owner, admin, organization } = await team();
    const monitor = await createMonitor(organization);

    expect((await call("delete", "/organizations/current", authHeaders(admin, organization), { confirmName: "Team" })).status).toBe(403);
    expect((await call("delete", "/organizations/current", authHeaders(owner, organization), { confirmName: "team" })).status).toBe(400);
    expect((await call("delete", "/organizations/current", authHeaders(owner, organization), {})).status).toBe(400);
    expect(await Organization.findByPk(organization.id)).not.toBeNull();

    expect((await call("delete", "/organizations/current", authHeaders(owner, organization), { confirmName: "Team" })).status).toBe(200);
    expect(await Organization.findByPk(organization.id)).toBeNull();
    expect(await Monitor.findByPk(monitor.id)).toBeNull();
    expect(await OrganizationMember.count({ where: { organizationId: organization.id } })).toBe(0);
  });

  it("never deletes a personal organization", async () => {
    const { accessToken, res } = await registerUser(app);
    const organizationId = res.body.responseData.organization.id;
    const name = res.body.responseData.organization.name;
    const result = await call("delete", "/organizations/current", bearer(accessToken, organizationId), { confirmName: name });
    expect(result.status).toBe(409);
    expect(await Organization.findByPk(organizationId)).not.toBeNull();
  });
});

describe("tenant isolation", () => {
  it("scopes every organization route to the membership of the caller", async () => {
    const mine = await team();
    const theirs = await team();
    const headers = authHeaders(mine.owner, theirs.organization);

    for (const [method, path, body] of [
      ["get", "/organizations/current"],
      ["patch", "/organizations/current", { name: "x" }],
      ["get", "/organizations/current/members"],
      ["get", "/organizations/current/invitations"],
      ["post", "/organizations/current/invitations", { email: "a@example.com", role: "member" }],
      ["delete", "/organizations/current", { confirmName: "Team" }],
    ]) {
      const res = await call(method, path, headers, body);
      expect(res.status, `${method} ${path}`).toBe(403);
    }
    expect((await Organization.findByPk(theirs.organization.id)).name).toBe("Team");
  });
});
