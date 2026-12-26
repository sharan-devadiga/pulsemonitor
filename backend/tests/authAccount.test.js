import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { sequelize } from "../src/helper/database.js";
import { closeRedis } from "../src/helper/redis.js";
import { mailer } from "../src/helper/mailer.js";
import { sha256 } from "../src/helper/crypto.js";
import { PasswordResetToken, RefreshToken, Organization, OrganizationMember, User } from "../src/model/index.js";
import { resetDatabase, resetRedis } from "./helpers.js";
import { addMember, createUser, createOrganization, TEST_PASSWORD } from "./factories.js";
import { bearer, extractToken, loginUser, registerUser, sessionHeaders } from "./authHelpers.js";

const app = createApp();
const NEW_PASSWORD = "Fresh#Pass9";
let mailSpy;

const api = {
  post: (path, headers = {}, body = {}) => request(app).post(`/api/v1${path}`).set(headers).send(body),
  patch: (path, headers = {}, body = {}) => request(app).patch(`/api/v1${path}`).set(headers).send(body),
  get: (path, headers = {}) => request(app).get(`/api/v1${path}`).set(headers),
};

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

const requestReset = async (email) => {
  const before = mailSpy.mock.calls.length;
  const res = await api.post("/auth/forgot-password", {}, { email });
  if (mailSpy.mock.calls.length === before) await new Promise((resolve) => setTimeout(resolve, 50));
  return res;
};

describe("forgot and reset password", () => {
  it("answers the same way for known and unknown emails and only mails known ones", async () => {
    const { body } = await registerUser(app);
    const known = await requestReset(body.email);
    const unknown = await requestReset("nobody@example.com");

    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(known.body).toEqual(unknown.body);
    expect(mailSpy).toHaveBeenCalledTimes(1);
    expect(mailSpy.mock.calls[0][0].to).toBe(body.email);
  });

  it("stores only a hash of the reset token", async () => {
    const { body } = await registerUser(app);
    await requestReset(body.email);
    const token = extractToken(mailSpy);
    const stored = await PasswordResetToken.findOne();
    expect(stored.tokenHash).toBe(sha256(token));
    expect(JSON.stringify(stored.toJSON())).not.toContain(token);
  });

  it("changes the password, revokes every session and burns the token", async () => {
    const { body, cookies } = await registerUser(app);
    await requestReset(body.email);
    const token = extractToken(mailSpy);

    const res = await api.post("/auth/reset-password", {}, { token, password: NEW_PASSWORD });
    expect(res.status).toBe(200);

    expect((await api.post("/auth/refresh", sessionHeaders(cookies))).status).toBe(401);
    expect((await loginUser(app, body.email, TEST_PASSWORD)).res.status).toBe(401);
    expect((await loginUser(app, body.email, NEW_PASSWORD)).res.status).toBe(200);

    const reuse = await api.post("/auth/reset-password", {}, { token, password: "Another#Pass1" });
    expect(reuse.status).toBe(400);
    expect((await loginUser(app, body.email, NEW_PASSWORD)).res.status).toBe(200);
  });

  it("rejects an expired token and a weak new password", async () => {
    const { body } = await registerUser(app);
    await requestReset(body.email);
    const token = extractToken(mailSpy);

    expect((await api.post("/auth/reset-password", {}, { token, password: "weak" })).status).toBe(400);

    await PasswordResetToken.update({ expiresAt: new Date(Date.now() - 1000) }, { where: {} });
    const expired = await api.post("/auth/reset-password", {}, { token, password: NEW_PASSWORD });
    expect(expired.status).toBe(400);
    expect((await loginUser(app, body.email, TEST_PASSWORD)).res.status).toBe(200);
  });

  it("rejects an unknown token", async () => {
    const res = await api.post("/auth/reset-password", {}, { token: "x".repeat(40), password: NEW_PASSWORD });
    expect(res.status).toBe(400);
  });

  it("a newer request does not let the old token reset twice", async () => {
    const { body } = await registerUser(app);
    await requestReset(body.email);
    const first = extractToken(mailSpy);
    await requestReset(body.email);
    const second = extractToken(mailSpy);

    expect((await api.post("/auth/reset-password", {}, { token: second, password: NEW_PASSWORD })).status).toBe(200);
    expect((await api.post("/auth/reset-password", {}, { token: first, password: "Other#Pass12" })).status).toBe(400);
  });
});

describe("change password", () => {
  it("needs the current password and keeps only the current session", async () => {
    const { body, cookies, accessToken } = await registerUser(app);
    const other = await loginUser(app, body.email);
    const headers = bearer(accessToken);

    const wrong = await api.post("/auth/change-password", headers, { currentPassword: "Wrong#Pass1", newPassword: NEW_PASSWORD });
    expect(wrong.status).toBe(400);

    const same = await api.post("/auth/change-password", headers, { currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD });
    expect(same.status).toBe(400);

    const weak = await api.post("/auth/change-password", headers, { currentPassword: TEST_PASSWORD, newPassword: "short" });
    expect(weak.status).toBe(400);

    const ok = await api.post("/auth/change-password", { ...headers, ...sessionHeaders(cookies) }, { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD });
    expect(ok.status).toBe(200);

    expect((await api.post("/auth/refresh", sessionHeaders(other.cookies))).status).toBe(401);
    expect((await loginUser(app, body.email, NEW_PASSWORD)).res.status).toBe(200);
    expect((await loginUser(app, body.email, TEST_PASSWORD)).res.status).toBe(401);
  });

  it("requires authentication", async () => {
    expect((await api.post("/auth/change-password", {}, { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD })).status).toBe(401);
  });
});

describe("profile", () => {
  it("returns the user with every organization and never leaks hashes", async () => {
    const { accessToken, body } = await registerUser(app);
    const res = await api.get("/auth/me", bearer(accessToken));
    expect(res.status).toBe(200);
    expect(res.body.responseData.user).toEqual({ id: expect.any(String), name: body.name, email: body.email });
    expect(res.body.responseData.organizations).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash|\$2[aby]\$/);
  });
});

describe("account deactivation", () => {
  it("needs the right password, then blocks login and existing access tokens", async () => {
    const { body, accessToken, cookies } = await registerUser(app);
    const headers = bearer(accessToken);

    expect((await api.post("/auth/deactivate", headers, { password: "Wrong#Pass1" })).status).toBe(400);
    expect((await api.get("/auth/me", headers)).status).toBe(200);

    expect((await api.post("/auth/deactivate", headers, { password: TEST_PASSWORD })).status).toBe(200);

    expect((await api.get("/auth/me", headers)).status).toBe(401);
    expect((await loginUser(app, body.email)).res.status).toBe(401);
    expect((await api.post("/auth/refresh", sessionHeaders(cookies))).status).toBe(401);
    expect((await User.findOne({ where: { email: body.email } })).isActive).toBe(false);
  });

  it("can be undone with reactivate", async () => {
    const { body, accessToken } = await registerUser(app);
    await api.post("/auth/deactivate", bearer(accessToken), { password: TEST_PASSWORD });

    const res = await api.post("/auth/reactivate", {}, { email: body.email, password: TEST_PASSWORD });
    expect(res.status).toBe(200);
    expect((await loginUser(app, body.email)).res.status).toBe(200);
  });

  it("is blocked while the user solely owns a shared organization", async () => {
    const { body, accessToken } = await registerUser(app);
    const user = await User.findOne({ where: { email: body.email } });
    const team = await createOrganization(user, { name: "Team" });
    await addMember(team, await createUser(), "member");

    const res = await api.post("/auth/deactivate", bearer(accessToken), { password: TEST_PASSWORD });
    expect(res.status).toBe(409);
    expect((await User.findByPk(user.id)).isActive).toBe(true);
  });

  it("removes the personal organization together with the account", async () => {
    const { accessToken, body } = await registerUser(app);
    const user = await User.findOne({ where: { email: body.email } });
    expect(await Organization.count({ where: { isPersonal: true } })).toBe(1);

    await api.post("/auth/deactivate", bearer(accessToken), { password: TEST_PASSWORD });
    expect(await Organization.count({ where: { isPersonal: true } })).toBe(0);
    expect(await OrganizationMember.count({ where: { userId: user.id } })).toBe(0);
    expect(await RefreshToken.count({ where: { userId: user.id, revokedAt: null } })).toBe(0);
  });
});
