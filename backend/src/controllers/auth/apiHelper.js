import { env } from "../../config/env.js";
import { TOKEN } from "../../config/constants.js";
import { randomToken } from "../../helper/crypto.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const cookieBase = { sameSite: "strict", secure: env.cookieSecure };
const refreshCookie = { ...cookieBase, httpOnly: true, path: TOKEN.REFRESH_COOKIE_PATH };
const csrfCookie = { ...cookieBase, httpOnly: false, path: "/" };

export const setSessionCookies = (res, refreshToken) => {
  const maxAge = env.refreshTokenDays * DAY_MS;
  res.cookie(TOKEN.REFRESH_COOKIE, refreshToken, { ...refreshCookie, maxAge });
  res.cookie(TOKEN.CSRF_COOKIE, randomToken(32), { ...csrfCookie, maxAge });
};

export const clearSessionCookies = (res) => {
  res.clearCookie(TOKEN.REFRESH_COOKIE, refreshCookie);
  res.clearCookie(TOKEN.CSRF_COOKIE, csrfCookie);
};

export const getRequestMeta = (req) => ({
  userAgent: (req.headers["user-agent"] || "").slice(0, 255) || null,
  ipAddress: req.ip ? req.ip.slice(0, 45) : null,
});

export const getRefreshToken = (req) => req.cookies?.[TOKEN.REFRESH_COOKIE];
