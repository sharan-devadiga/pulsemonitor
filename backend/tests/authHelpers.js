import request from "supertest";
import { TEST_PASSWORD } from "./factories.js";

export const parseCookies = (res) => {
  const cookies = {};
  for (const line of res.headers["set-cookie"] || []) {
    const [pair] = line.split(";");
    const index = pair.indexOf("=");
    cookies[pair.slice(0, index)] = pair.slice(index + 1);
  }
  return cookies;
};

export const sessionHeaders = (cookies) => ({
  Cookie: `refreshToken=${cookies.refreshToken}; csrfToken=${cookies.csrfToken}`,
  "X-CSRF-Token": cookies.csrfToken,
});

export const registerUser = async (app, overrides = {}) => {
  const body = {
    name: "Sam Rivera",
    email: `sam-${Math.random().toString(36).slice(2, 8)}@example.com`,
    password: TEST_PASSWORD,
    ...overrides,
  };
  const res = await request(app).post("/api/v1/auth/register").send(body);
  return { res, body, cookies: parseCookies(res), accessToken: res.body.responseData.accessToken };
};

export const loginUser = async (app, email, password = TEST_PASSWORD) => {
  const res = await request(app).post("/api/v1/auth/login").send({ email, password });
  return { res, cookies: parseCookies(res), accessToken: res.body.responseData?.accessToken };
};

export const bearer = (token, organizationId) => ({
  Authorization: `Bearer ${token}`,
  ...(organizationId ? { "X-Organization-Id": organizationId } : {}),
});

export const extractToken = (mailSpy) => {
  const call = mailSpy.mock.calls.at(-1)[0];
  return call.text.match(/token=([A-Za-z0-9_-]+)/)[1];
};
