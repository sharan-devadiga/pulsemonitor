import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import { isBlockedAddress, validateUrl, resolveGuardOptions, assertSafeUrl, GuardError } from "../src/utils/urlGuard.js";
import { safeRequest } from "../src/utils/safeHttpClient.js";
import { runCheck } from "../src/services/checkService.js";

const options = resolveGuardOptions({ allowPrivate: false });

describe("blocked address ranges", () => {
  const blocked = [
    "127.0.0.1", "127.255.255.254", "10.0.0.1", "10.255.255.255", "172.16.0.1", "172.31.255.255",
    "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
    "192.0.0.1", "198.18.0.1", "240.0.0.1",
    "::1", "::", "fc00::1", "fd12:3456::1", "fe80::1", "ff02::1",
    "::ffff:127.0.0.1", "::ffff:10.0.0.1", "::ffff:169.254.169.254", "64:ff9b::7f00:1", "2002:7f00:1::1",
  ];
  const allowed = ["8.8.8.8", "1.1.1.1", "93.184.216.34", "172.32.0.1", "2606:4700:4700::1111", "2001:4860:4860::8888"];

  it.each(blocked)("blocks %s", (address) => {
    expect(isBlockedAddress(address)).toBe(true);
  });

  it.each(allowed)("allows %s", (address) => {
    expect(isBlockedAddress(address)).toBe(false);
  });

  it("blocks values that are not an IP address", () => {
    expect(isBlockedAddress("not-an-ip")).toBe(true);
  });
});

describe("url validation", () => {
  it.each([
    "http://localhost/", "http://LOCALHOST./", "http://app.localhost/", "http://db.internal/", "http://printer.local/",
    "http://127.0.0.1/", "http://[::1]/", "http://[::ffff:7f00:1]/", "http://169.254.169.254/latest/meta-data",
    "http://2130706433/", "http://0x7f000001/", "http://0177.0.0.1/", "http://127.1/",
    "ftp://example.com/", "file:///etc/passwd", "javascript:alert(1)",
    "http://user:pass@example.com/", "http://example.com:22/", "http://example.com:6379/",
    "", "not a url",
  ])("rejects %s", (input) => {
    expect(() => validateUrl(input, options)).toThrow(GuardError);
  });

  it("accepts public http and https urls on allowed ports", () => {
    expect(validateUrl("https://example.com/path?q=1", options).hostname).toBe("example.com");
    expect(validateUrl("http://example.com:8080/", options).port).toBe("8080");
  });

  it("rejects overly long urls", () => {
    expect(() => validateUrl(`https://example.com/${"a".repeat(2100)}`, options)).toThrow(GuardError);
  });
});

describe("dns resolution checks", () => {
  it("rejects a host when any resolved address is private", async () => {
    const lookup = async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "10.0.0.5", family: 4 },
    ];
    await expect(assertSafeUrl("https://mixed.example.com", { lookup, allowPrivate: false })).rejects.toMatchObject({
      code: "BLOCKED_DESTINATION",
    });
  });

  it("reports unresolved hosts as dns errors", async () => {
    const lookup = async () => {
      throw new Error("ENOTFOUND");
    };
    await expect(assertSafeUrl("https://missing.example.com", { lookup, allowPrivate: false })).rejects.toMatchObject({
      code: "DNS_ERROR",
    });
  });
});

describe("requests against a local server", () => {
  let server;
  let port;
  let hits;
  const local = { allowPrivate: true };

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      hits.push({ url: req.url, host: req.headers.host, authorization: req.headers.authorization });
      if (req.url === "/ok") return res.end("hello world");
      if (req.url === "/big") return res.end("x".repeat(400000));
      if (req.url === "/loop") {
        res.writeHead(302, { location: "/loop" });
        return res.end();
      }
      if (req.url === "/to-private") {
        res.writeHead(302, { location: "http://169.254.169.254/latest/meta-data" });
        return res.end();
      }
      if (req.url === "/to-ftp") {
        res.writeHead(302, { location: "ftp://example.com/file" });
        return res.end();
      }
      if (req.url === "/hop") {
        res.writeHead(302, { location: "/ok" });
        return res.end();
      }
      res.statusCode = 404;
      res.end();
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = server.address().port;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  const reset = () => {
    hits = [];
  };

  it("follows a same host redirect and returns the final response", async () => {
    reset();
    const res = await safeRequest({ url: `http://127.0.0.1:${port}/hop`, timeoutMs: 3000, readBody: true }, local);
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe("hello world");
    expect(hits.map((hit) => hit.url)).toEqual(["/hop", "/ok"]);
  });

  it("stops redirect loops after the configured limit", async () => {
    reset();
    await expect(
      safeRequest({ url: `http://127.0.0.1:${port}/loop`, timeoutMs: 3000 }, { ...local, maxRedirects: 3 }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REDIRECTS" });
    expect(hits).toHaveLength(4);
  });

  it("blocks a redirect to a private address and never connects to it", async () => {
    reset();
    await expect(
      safeRequest({ url: `http://127.0.0.1:${port}/to-private`, timeoutMs: 3000 }, { allowPrivate: false, lookup: async () => [{ address: "127.0.0.1", family: 4 }] }),
    ).rejects.toMatchObject({ code: "BLOCKED_DESTINATION" });
  });

  it("blocks a redirect to a non http scheme", async () => {
    reset();
    await expect(
      safeRequest({ url: `http://127.0.0.1:${port}/to-ftp`, timeoutMs: 3000 }, local),
    ).rejects.toMatchObject({ code: "BLOCKED_DESTINATION" });
  });

  it("rejects a response body above the size limit", async () => {
    reset();
    await expect(
      safeRequest({ url: `http://127.0.0.1:${port}/big`, timeoutMs: 3000, readBody: true }, { ...local, bodyLimit: 262144 }),
    ).rejects.toMatchObject({ code: "RESPONSE_TOO_LARGE" });
  });

  it("does not read the body when no content check is requested", async () => {
    reset();
    const res = await safeRequest({ url: `http://127.0.0.1:${port}/big`, timeoutMs: 3000 }, { ...local, bodyLimit: 1000 });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBeNull();
  });

  it("does not forward custom headers to a different origin", async () => {
    reset();
    const other = http.createServer((req, res) => {
      hits.push({ url: req.url, host: req.headers.host, authorization: req.headers.authorization });
      res.end("other");
    });
    await new Promise((resolve) => other.listen(0, "127.0.0.1", resolve));
    const otherPort = other.address().port;

    const redirector = http.createServer((req, res) => {
      hits.push({ url: req.url, host: req.headers.host, authorization: req.headers.authorization });
      res.writeHead(302, { location: `http://127.0.0.1:${otherPort}/landing` });
      res.end();
    });
    await new Promise((resolve) => redirector.listen(0, "127.0.0.1", resolve));
    const redirectorPort = redirector.address().port;

    await safeRequest(
      { url: `http://127.0.0.1:${redirectorPort}/start`, headers: { authorization: "Bearer secret" }, timeoutMs: 3000 },
      local,
    );

    const first = hits.find((hit) => hit.url === "/start");
    const landing = hits.find((hit) => hit.url === "/landing");
    expect(first.authorization).toBe("Bearer secret");
    expect(landing.authorization).toBeUndefined();

    await new Promise((resolve) => other.close(resolve));
    await new Promise((resolve) => redirector.close(resolve));
  });

  it("connects only to the address it validated (dns pinning)", async () => {
    reset();
    let lookups = 0;
    const lookup = async () => {
      lookups += 1;
      return [{ address: "127.0.0.1", family: 4 }];
    };
    const res = await safeRequest(
      { url: `http://pinned.example.test:${port}/ok`, timeoutMs: 3000 },
      { allowPrivate: true, lookup },
    );
    expect(res.statusCode).toBe(200);
    expect(lookups).toBe(1);
    expect(hits[0].host).toBe(`pinned.example.test:${port}`);
  });

  it("defeats dns rebinding: a host that answers public first and private later never reaches the private server", async () => {
    reset();
    let calls = 0;
    const lookup = async () => {
      calls += 1;
      return calls === 1
        ? [{ address: "93.184.216.34", family: 4 }]
        : [{ address: "127.0.0.1", family: 4 }];
    };
    const result = await runCheck(
      { url: `http://rebind.example.test:${port}/ok`, timeoutMs: 1500, expectedStatusCodes: [200] },
      { allowPrivate: false, lookup, allowedPorts: [port] },
    );
    expect(result.isSuccess).toBe(false);
    expect(hits).toHaveLength(0);
    expect(calls).toBe(1);
  });

  it("a host resolving only to a private address is reported as blocked", async () => {
    reset();
    const result = await runCheck(
      { url: `http://internal.example.test:${port}/ok`, timeoutMs: 1500 },
      { allowPrivate: false, lookup: async () => [{ address: "127.0.0.1", family: 4 }], allowedPorts: [port] },
    );
    expect(result).toMatchObject({ isSuccess: false, errorCode: "BLOCKED_DESTINATION" });
    expect(result.errorMessage).not.toMatch(/127\.0\.0\.1/);
    expect(hits).toHaveLength(0);
  });
});

describe("check results", () => {
  let server;
  let port;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === "/slow") return setTimeout(() => res.end("late"), 1500);
      if (req.url === "/fail") {
        res.statusCode = 503;
        return res.end("down");
      }
      res.end("status: healthy");
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = server.address().port;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  const local = { allowPrivate: true };

  it("passes when status and content match", async () => {
    const result = await runCheck(
      { url: `http://127.0.0.1:${port}/`, timeoutMs: 3000, expectedContent: "healthy" },
      local,
    );
    expect(result).toMatchObject({ isSuccess: true, statusCode: 200, errorCode: null });
    expect(result.responseTimeMs).toBeGreaterThanOrEqual(0);
  });

  it("fails with a status mismatch", async () => {
    const result = await runCheck({ url: `http://127.0.0.1:${port}/fail`, timeoutMs: 3000 }, local);
    expect(result).toMatchObject({ isSuccess: false, statusCode: 503, errorCode: "STATUS_MISMATCH" });
  });

  it("accepts a non 200 status when it is expected", async () => {
    const result = await runCheck(
      { url: `http://127.0.0.1:${port}/fail`, timeoutMs: 3000, expectedStatusCodes: [503] },
      local,
    );
    expect(result.isSuccess).toBe(true);
  });

  it("fails with a content mismatch", async () => {
    const result = await runCheck(
      { url: `http://127.0.0.1:${port}/`, timeoutMs: 3000, expectedContent: "absent" },
      local,
    );
    expect(result).toMatchObject({ isSuccess: false, errorCode: "CONTENT_MISMATCH" });
  });

  it("times out slow responses", async () => {
    const result = await runCheck({ url: `http://127.0.0.1:${port}/slow`, timeoutMs: 1000 }, local);
    expect(result).toMatchObject({ isSuccess: false, errorCode: "TIMEOUT" });
  });

  it("reports refused connections", async () => {
    const result = await runCheck({ url: "http://127.0.0.1:1/", timeoutMs: 2000 }, local);
    expect(result).toMatchObject({ isSuccess: false, errorCode: "CONNECTION_ERROR" });
  });
});
