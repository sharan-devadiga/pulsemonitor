import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { sequelize } from "../src/helper/database.js";
import { RefreshToken, User } from "../src/model/index.js";
import { bearer, loginUser, parseCookies, registerUser, sessionHeaders } from "./authHelpers.js";
import { TEST_PASSWORD } from "./factories.js";
import { resetDatabase } from "./helpers.js";

const app = createApp();

beforeEach(resetDatabase);
afterAll(() => sequelize.close());

const refresh = (cookies, headers = sessionHeaders(cookies)) =>
  request(app).post("/api/v1/auth/refresh").set(headers);

describe("login", () => {
  it("returns organizations and tokens for valid credentials", async () => {
    const { body } = await registerUser(app);
    const { res, cookies } = await loginUser(app, body.email);

    expect(res.status).toBe(200);
    expect(res.body.responseData.organizations).toHaveLength(1);
    expect(res.body.responseData.lastOrganizationId).toBe(res.body.responseData.organizations[0].id);
    expect(cookies.refreshToken).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash/);
  });

  it("gives the same response for an unknown email and a wrong password", async () => {
    const { body } = await registerUser(app);
    const wrongPassword = await loginUser(app, body.email, "Wrong-pass1!");
    const unknownEmail = await loginUser(app, "nobody@example.com");

    expect(wrongPassword.res.status).toBe(401);
    expect(unknownEmail.res.status).toBe(401);
    expect(wrongPassword.res.body).toEqual(unknownEmail.res.body);
  });

  it("is case insensitive on email", async () => {
    const { body } = await registerUser(app, { email: "mixed@example.com" });
    const { res } = await loginUser(app, "MIXED@example.com");
    expect(res.status).toBe(200);
    expect(body.email).toBe("mixed@example.com");
  });
});

describe("authenticated access", () => {
  it("rejects missing, malformed and tampered tokens", async () => {
    const { accessToken } = await registerUser(app);

    expect((await request(app).get("/api/v1/auth/me")).status).toBe(401);
    expect((await request(app).get("/api/v1/auth/me").set("Authorization", "Bearer nope")).status).toBe(401);
    expect(
      (await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${accessToken}x`)).status,
    ).toBe(401);
    expect((await request(app).get("/api/v1/auth/me").set(bearer(accessToken))).status).toBe(200);
  });

  it("updates the profile name and rejects invalid names", async () => {
    const { accessToken } = await registerUser(app);
    const ok = await request(app).patch("/api/v1/auth/me").set(bearer(accessToken)).send({ name: "New Name" });
    const bad = await request(app).patch("/api/v1/auth/me").set(bearer(accessToken)).send({ name: " " });

    expect(ok.status).toBe(200);
    expect(ok.body.responseData.user.name).toBe("New Name");
    expect(bad.status).toBe(400);
  });
});

describe("refresh token rotation", () => {
  it("issues a new token and marks the old one used", async () => {
    const { cookies } = await registerUser(app);
    const res = await refresh(cookies);
    const next = parseCookies(res);

    expect(res.status).toBe(200);
    expect(res.body.responseData.accessToken).toBeTruthy();
    expect(next.refreshToken).toBeTruthy();
    expect(next.refreshToken).not.toBe(cookies.refreshToken);
    expect(await RefreshToken.count({ where: { usedAt: null } })).toBe(1);
    expect(await RefreshToken.count()).toBe(2);
  });

  it("keeps the same family across rotations", async () => {
    const { cookies } = await registerUser(app);
    const second = parseCookies(await refresh(cookies));
    await refresh({ ...second, csrfToken: second.csrfToken });
    const families = await RefreshToken.findAll({ attributes: ["familyId"], group: ["familyId"] });
    expect(families).toHaveLength(1);
  });

  it("revokes the whole family when a rotated token is reused", async () => {
    const { cookies } = await registerUser(app);
    const rotated = parseCookies(await refresh(cookies));

    const reuse = await refresh(cookies);
    expect(reuse.status).toBe(401);

    const afterReuse = await refresh(rotated);
    expect(afterReuse.status).toBe(401);
    expect(await RefreshToken.count({ where: { revokedAt: null } })).toBe(0);
  });

  it("does not touch other sessions of the same user when one family is compromised", async () => {
    const { body, cookies } = await registerUser(app);
    const other = await loginUser(app, body.email);
    await refresh(cookies);
    await refresh(cookies);

    expect((await refresh(other.cookies)).status).toBe(200);
  });

  it("allows only one of two concurrent refreshes with the same token", async () => {
    const { cookies } = await registerUser(app);
    const results = await Promise.all([refresh(cookies), refresh(cookies)]);
    const statuses = results.map((item) => item.status).sort();

    expect(statuses).toEqual([200, 401]);
    expect(await RefreshToken.count({ where: { revokedAt: null } })).toBe(0);
  });

  it("rejects an expired token", async () => {
    const { cookies } = await registerUser(app);
    await RefreshToken.update({ expiresAt: new Date(Date.now() - 1000) }, { where: {} });
    expect((await refresh(cookies)).status).toBe(401);
  });

  it("rejects an unknown token and a missing cookie", async () => {
    const forged = { refreshToken: "forged-token-value", csrfToken: "csrf" };
    expect((await refresh(forged)).status).toBe(401);
    const res = await request(app).post("/api/v1/auth/refresh").set({ Cookie: "csrfToken=abc", "X-CSRF-Token": "abc" });
    expect(res.status).toBe(401);
  });

  it("stops refreshing once the user is deactivated", async () => {
    const { cookies } = await registerUser(app);
    await User.update({ isActive: false }, { where: {} });
    expect((await refresh(cookies)).status).toBe(401);
  });
});

describe("csrf protection", () => {
  it("rejects refresh and logout without a matching csrf header", async () => {
    const { cookies } = await registerUser(app);
    const cookie = `refreshToken=${cookies.refreshToken}; csrfToken=${cookies.csrfToken}`;

    const missing = await request(app).post("/api/v1/auth/refresh").set({ Cookie: cookie });
    const wrong = await request(app).post("/api/v1/auth/refresh").set({ Cookie: cookie, "X-CSRF-Token": "other" });
    const logout = await request(app).post("/api/v1/auth/logout").set({ Cookie: cookie });

    expect(missing.status).toBe(403);
    expect(wrong.status).toBe(403);
    expect(logout.status).toBe(403);
    expect(await RefreshToken.count({ where: { usedAt: null, revokedAt: null } })).toBe(1);
  });

  it("rejects logout-all without csrf even with a valid access token", async () => {
    const { accessToken } = await registerUser(app);
    const res = await request(app).post("/api/v1/auth/logout-all").set(bearer(accessToken));
    expect(res.status).toBe(403);
  });
});

describe("logout", () => {
  it("revokes the current session only", async () => {
    const { body, cookies } = await registerUser(app);
    const other = await loginUser(app, body.email);

    const res = await request(app).post("/api/v1/auth/logout").set(sessionHeaders(cookies));
    expect(res.status).toBe(200);
    expect((await refresh(cookies)).status).toBe(401);
    expect((await refresh(other.cookies)).status).toBe(200);
  });

  it("logout-all revokes every session of the user and no one else", async () => {
    const first = await registerUser(app);
    const second = await loginUser(app, first.body.email);
    const stranger = await registerUser(app);

    const res = await request(app)
      .post("/api/v1/auth/logout-all")
      .set({ ...bearer(first.accessToken), ...sessionHeaders(first.cookies) });
    expect(res.status).toBe(200);

    expect((await refresh(first.cookies)).status).toBe(401);
    expect((await refresh(second.cookies)).status).toBe(401);
    expect((await refresh(stranger.cookies)).status).toBe(200);
  });
});

describe("reactivation", () => {
  it("rejects wrong credentials", async () => {
    const { body } = await registerUser(app);
    const res = await request(app).post("/api/v1/auth/reactivate").send({ email: body.email, password: "Wrong-pass1!" });
    expect(res.status).toBe(401);
  });

  it("is a no-op for an active account", async () => {
    const { body } = await registerUser(app);
    const res = await request(app).post("/api/v1/auth/reactivate").send({ email: body.email, password: TEST_PASSWORD });
    expect(res.status).toBe(200);
  });
});
