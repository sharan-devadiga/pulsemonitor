import dns from "node:dns/promises";
import ipaddr from "ipaddr.js";
import { env } from "../config/env.js";
import { MONITOR_LIMITS } from "../config/constants.js";

export class GuardError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "GuardError";
    this.code = code;
  }
}

const blockedSuffixes = [".localhost", ".local", ".internal", ".localdomain"];

export const resolveGuardOptions = (overrides = {}) => ({
  allowPrivate: env.allowPrivateTargets,
  allowedPorts: env.allowedPorts,
  maxRedirects: env.maxRedirects,
  bodyLimit: env.responseBodyLimitBytes,
  lookup: (hostname) => dns.lookup(hostname, { all: true, verbatim: true }),
  ...overrides,
});

const ipv4FromBytes = (bytes) => new ipaddr.IPv4(bytes);

const isBlockedIPv4 = (address) => address.range() !== "unicast";

export const isBlockedAddress = (value) => {
  let address;
  try {
    address = ipaddr.parse(value);
  } catch {
    return true;
  }

  if (address.kind() === "ipv4") return isBlockedIPv4(address);

  if (address.isIPv4MappedAddress()) return isBlockedIPv4(address.toIPv4Address());

  const range = address.range();
  const { parts } = address;

  if (range === "rfc6052" || range === "rfc6145") {
    const bytes = [parts[6] >> 8, parts[6] & 255, parts[7] >> 8, parts[7] & 255];
    return isBlockedIPv4(ipv4FromBytes(bytes));
  }

  if (range === "6to4") {
    const bytes = [parts[1] >> 8, parts[1] & 255, parts[2] >> 8, parts[2] & 255];
    return isBlockedIPv4(ipv4FromBytes(bytes));
  }

  return range !== "unicast";
};

const stripBrackets = (hostname) =>
  hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;

export const validateUrl = (input, options) => {
  if (typeof input !== "string" || input.length === 0 || input.length > MONITOR_LIMITS.MAX_URL_LENGTH) {
    throw new GuardError("INVALID_URL", "is not a valid URL");
  }

  let url;
  try {
    url = new URL(input);
  } catch {
    throw new GuardError("INVALID_URL", "is not a valid URL");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new GuardError("BLOCKED_DESTINATION", "must use http or https");
  }

  if (url.username || url.password) {
    throw new GuardError("BLOCKED_DESTINATION", "must not contain a username or password");
  }

  if (options.allowPrivate) return url;

  const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));
  if (!options.allowedPorts.includes(port)) {
    throw new GuardError("BLOCKED_DESTINATION", "uses a port that is not allowed");
  }

  const hostname = stripBrackets(url.hostname.toLowerCase().replace(/\.$/, ""));

  if (
    hostname === "localhost" ||
    blockedSuffixes.some((suffix) => hostname.endsWith(suffix))
  ) {
    throw new GuardError("BLOCKED_DESTINATION", "points to a destination that is not allowed");
  }

  if (ipaddr.isValid(hostname) && isBlockedAddress(hostname)) {
    throw new GuardError("BLOCKED_DESTINATION", "points to a destination that is not allowed");
  }

  return url;
};

export const resolveHost = async (hostname, options) => {
  const host = stripBrackets(hostname);

  if (ipaddr.isValid(host)) {
    if (!options.allowPrivate && isBlockedAddress(host)) {
      throw new GuardError("BLOCKED_DESTINATION", "points to a destination that is not allowed");
    }
    return [{ address: host, family: host.includes(":") ? 6 : 4 }];
  }

  let addresses;
  try {
    addresses = await options.lookup(host);
  } catch {
    throw new GuardError("DNS_ERROR", "could not be resolved");
  }

  if (!Array.isArray(addresses) || addresses.length === 0) {
    throw new GuardError("DNS_ERROR", "could not be resolved");
  }

  if (!options.allowPrivate && addresses.some((entry) => isBlockedAddress(entry.address))) {
    throw new GuardError("BLOCKED_DESTINATION", "points to a destination that is not allowed");
  }

  return addresses.map((entry) => ({ address: entry.address, family: entry.family }));
};

export const assertSafeUrl = async (input, overrides = {}) => {
  const options = resolveGuardOptions(overrides);
  const url = validateUrl(input, options);
  await resolveHost(url.hostname, options);
  return url;
};
