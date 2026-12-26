import { Agent, request } from "undici";
import { ERROR_CODE } from "../config/constants.js";
import { GuardError, resolveGuardOptions, resolveHost, validateUrl } from "./urlGuard.js";

export class CheckError extends Error {
  constructor(code) {
    super(code);
    this.name = "CheckError";
    this.code = code;
  }
}

const redirectStatuses = new Set([301, 302, 303, 307, 308]);

const createLookup = (options) => (hostname, lookupOptions, callback) => {
  const done = typeof lookupOptions === "function" ? lookupOptions : callback;
  const wantsAll = typeof lookupOptions === "object" && lookupOptions.all;

  resolveHost(hostname, options).then(
    (addresses) => {
      if (wantsAll) return done(null, addresses);
      return done(null, addresses[0].address, addresses[0].family);
    },
    (error) => done(error),
  );
};

export const classifyError = (error) => {
  if (error instanceof CheckError) return error;

  const guard = error instanceof GuardError ? error : error?.cause instanceof GuardError ? error.cause : null;
  if (guard) {
    if (guard.code === "DNS_ERROR") return new CheckError(ERROR_CODE.DNS_ERROR);
    if (guard.code === "BLOCKED_DESTINATION") return new CheckError(ERROR_CODE.BLOCKED_DESTINATION);
    return new CheckError(ERROR_CODE.REQUEST_FAILED);
  }

  const code = String(error?.code || error?.cause?.code || "");
  const name = error?.name || "";

  if (name === "TimeoutError" || name === "AbortError" || code === "ETIMEDOUT" || /^UND_ERR_.*TIMEOUT$/.test(code)) {
    return new CheckError(ERROR_CODE.TIMEOUT);
  }
  if (["ENOTFOUND", "EAI_AGAIN", "EAI_NODATA", "EAI_FAIL"].includes(code)) {
    return new CheckError(ERROR_CODE.DNS_ERROR);
  }
  if (/CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY|HOSTNAME_MISMATCH/.test(code)) {
    return new CheckError(ERROR_CODE.TLS_ERROR);
  }
  if (
    ["ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH", "EPIPE", "UND_ERR_SOCKET", "UND_ERR_CLOSED"].includes(code)
  ) {
    return new CheckError(ERROR_CODE.CONNECTION_ERROR);
  }
  return new CheckError(ERROR_CODE.REQUEST_FAILED);
};

const readBodyWithLimit = async (body, headers, limit) => {
  const declared = Number(headers["content-length"]);
  if (Number.isFinite(declared) && declared > limit) {
    body.destroy();
    throw new CheckError(ERROR_CODE.RESPONSE_TOO_LARGE);
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of body) {
    size += chunk.length;
    if (size > limit) {
      body.destroy();
      throw new CheckError(ERROR_CODE.RESPONSE_TOO_LARGE);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
};

const discardBody = (body) => {
  body.on("error", () => {});
  body.destroy();
};

export const safeRequest = async (
  { url, method = "GET", headers = {}, body, timeoutMs, readBody = false, noFollowStatuses = [] },
  overrides = {},
) => {
  const options = resolveGuardOptions(overrides);
  const started = performance.now();
  const agent = new Agent({
    connect: { lookup: createLookup(options), timeout: timeoutMs },
    headersTimeout: timeoutMs,
    bodyTimeout: timeoutMs,
    pipelining: 0,
  });
  const signal = AbortSignal.timeout(timeoutMs);

  try {
    const origin = validateUrl(url, options).origin;
    let current = new URL(url);
    let currentMethod = method;
    let currentBody = body;
    let redirects = 0;

    for (;;) {
      const response = await request(current, {
        method: currentMethod,
        headers: current.origin === origin ? headers : {},
        body: currentBody,
        dispatcher: agent,
        signal,
      });

      const location = response.headers.location;
      const follow =
        redirectStatuses.has(response.statusCode) &&
        typeof location === "string" &&
        !noFollowStatuses.includes(response.statusCode);

      if (follow) {
        discardBody(response.body);
        if (redirects >= options.maxRedirects) throw new CheckError(ERROR_CODE.TOO_MANY_REDIRECTS);
        redirects += 1;

        let next;
        try {
          next = new URL(location, current);
        } catch {
          throw new CheckError(ERROR_CODE.REQUEST_FAILED);
        }
        current = validateUrl(next.href, options);

        if (response.statusCode === 303 || ((response.statusCode === 301 || response.statusCode === 302) && currentMethod === "POST")) {
          if (currentMethod !== "HEAD") currentMethod = "GET";
          currentBody = undefined;
        }
        continue;
      }

      let text = null;
      if (readBody && currentMethod !== "HEAD") {
        text = await readBodyWithLimit(response.body, response.headers, options.bodyLimit);
      } else {
        discardBody(response.body);
      }

      return {
        statusCode: response.statusCode,
        body: text,
        responseTimeMs: Math.round(performance.now() - started),
      };
    }
  } catch (error) {
    throw classifyError(error);
  } finally {
    agent.destroy().catch(() => {});
  }
};
