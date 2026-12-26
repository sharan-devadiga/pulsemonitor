import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { sequelize } from "../src/helper/database.js";
import { Organization, OrganizationMember, RefreshToken, User } from "../src/model/index.js";
import { registerUser } from "./authHelpers.js";
import { resetDatabase } from "./helpers.js";

const app = createApp();

beforeEach(resetDatabase);
afterAll(() => sequelize.close());

describe("registration", () => {
  it("creates the user, a personal organization and an owner membership", async () => {
    const { res, body } = await registerUser(app, { email: "Sam@Example.com" });

    expect(res.status).toBe(201);
    expect(res.body.responseData.user.email).toBe("sam@example.com");
    expect(res.body.responseData.organization).toMatchObject({ isPersonal: true, role: "owner" });
    expect(res.body.responseData.accessToken).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|tokenHash/);

    const user = await User.findOne({ where: { email: "sam@example.com" } });
    expect(user.passwordHash).not.toContain(body.password);
    expect(user.lastOrganizationId).toBe(res.body.responseData.organization.id);

    const memberships = await OrganizationMember.findAll({ where: { userId: user.id } });
    expect(memberships).toHaveLength(1);
    expect(memberships[0].role).toBe("owner");
    expect(await RefreshToken.count({ where: { userId: user.id } })).toBe(1);
  });

  it("sets an httpOnly refresh cookie and a readable csrf cookie", async () => {
    const { res } = await registerUser(app);
    const cookies = res.headers["set-cookie"];
    const refresh = cookies.find((line) => line.startsWith("refreshToken="));
    const csrf = cookies.find((line) => line.startsWith("csrfToken="));

    expect(refresh).toMatch(/HttpOnly/);
    expect(refresh).toMatch(/SameSite=Strict/);
    expect(refresh).toMatch(/Path=\/api\/v1\/auth/);
    expect(csrf).not.toMatch(/HttpOnly/);
  });

  it("rolls back everything when the organization cannot be created", async () => {
    const original = Organization.create;
    Organization.create = () => Promise.reject(new Error("forced failure"));
    try {
      const { res, body } = await registerUser(app);
      expect(res.status).toBe(500);
      expect(await User.count({ where: { email: body.email } })).toBe(0);
      expect(await RefreshToken.count()).toBe(0);
    } finally {
      Organization.create = original;
    }
  });

  it("rejects a duplicate email regardless of case", async () => {
    await registerUser(app, { email: "dup@example.com" });
    const { res } = await registerUser(app, { email: "DUP@example.com" });
    expect(res.status).toBe(409);
    expect(await User.count()).toBe(1);
  });

  it.each([
    ["too short", "Aa1!"],
    ["no uppercase", "passw0rd!"],
    ["no digit", "Password!"],
    ["no special character", "Passw0rdd"],
  ])("rejects a weak password (%s)", async (label, password) => {
    const { res } = await registerUser(app, { password });
    expect(res.status).toBe(400);
    expect(res.body.responseData.errors[0].field).toBe("password");
    expect(await User.count()).toBe(0);
  });

  it("rejects invalid email and unsafe names", async () => {
    const badEmail = await registerUser(app, { email: "not-an-email" });
    const badName = await registerUser(app, { name: "<script>alert(1)</script>" });
    expect(badEmail.res.status).toBe(400);
    expect(badName.res.status).toBe(400);
  });

  it("rejects an empty body", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({});
    expect(res.status).toBe(400);
    expect(res.body.responseData.errors.length).toBeGreaterThanOrEqual(3);
  });
});
