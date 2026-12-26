import { z } from "zod";
import {
  CHECK_INTERVALS,
  HTTP_METHODS,
  METHODS_WITH_BODY,
  MONITOR_LIMITS,
  MONITOR_STATUS,
} from "../config/constants.js";

const forbiddenHeaders = ["host", "content-length", "connection", "transfer-encoding", "cookie"];
const headerNamePattern = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;

const headerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(headerNamePattern, "is not a valid header name")
    .refine((name) => !forbiddenHeaders.includes(name.toLowerCase()), "is not allowed"),
  value: z
    .string()
    .max(1000)
    .refine((value) => !/[\r\n\0]/.test(value), "must not contain line breaks"),
});

const fields = {
  name: z.string().trim().min(1).max(100),
  url: z.string().trim().min(1).max(MONITOR_LIMITS.MAX_URL_LENGTH),
  method: z.enum(HTTP_METHODS),
  requestBody: z.string().max(MONITOR_LIMITS.MAX_BODY_LENGTH).nullable(),
  intervalSeconds: z.number().int().refine((value) => CHECK_INTERVALS.includes(value), {
    message: `must be one of ${CHECK_INTERVALS.join(", ")}`,
  }),
  timeoutMs: z.number().int().min(MONITOR_LIMITS.MIN_TIMEOUT_MS).max(MONITOR_LIMITS.MAX_TIMEOUT_MS),
  expectedStatusCodes: z.array(z.number().int().min(100).max(599)).min(1).max(10),
  expectedContent: z.string().trim().min(1).max(255).nullable(),
  headers: z
    .array(headerSchema)
    .max(MONITOR_LIMITS.MAX_HEADERS)
    .refine(
      (headers) => new Set(headers.map((header) => header.name.toLowerCase())).size === headers.length,
      "contains duplicate header names",
    ),
};

const crossChecks = (value, ctx) => {
  if (value.requestBody && value.method && !METHODS_WITH_BODY.includes(value.method)) {
    ctx.addIssue({ code: "custom", path: ["requestBody"], message: "is not allowed for this method" });
  }
  if (value.expectedContent && value.method === "HEAD") {
    ctx.addIssue({ code: "custom", path: ["expectedContent"], message: "is not allowed for HEAD requests" });
  }
};

export const createMonitorBody = z
  .object({
    name: fields.name,
    url: fields.url,
    method: fields.method.default("GET"),
    requestBody: fields.requestBody.optional(),
    intervalSeconds: fields.intervalSeconds.default(300),
    timeoutMs: fields.timeoutMs.default(MONITOR_LIMITS.DEFAULT_TIMEOUT_MS),
    expectedStatusCodes: fields.expectedStatusCodes.default([200]),
    expectedContent: fields.expectedContent.optional(),
    headers: fields.headers.default([]),
  })
  .strict()
  .superRefine(crossChecks);

export const updateMonitorBody = z
  .object({
    name: fields.name,
    url: fields.url,
    method: fields.method,
    requestBody: fields.requestBody,
    intervalSeconds: fields.intervalSeconds,
    timeoutMs: fields.timeoutMs,
    expectedStatusCodes: fields.expectedStatusCodes,
    expectedContent: fields.expectedContent,
    headers: fields.headers,
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });

export const testMonitorBody = z
  .object({
    url: fields.url,
    method: fields.method.default("GET"),
    requestBody: fields.requestBody.optional(),
    timeoutMs: fields.timeoutMs.default(MONITOR_LIMITS.DEFAULT_TIMEOUT_MS),
    expectedStatusCodes: fields.expectedStatusCodes.default([200]),
    expectedContent: fields.expectedContent.optional(),
    headers: fields.headers.default([]),
  })
  .strict()
  .superRefine(crossChecks);

export const monitorIdParams = z.object({ id: z.uuid() });

const booleanQuery = z.enum(["true", "false"]).transform((value) => value === "true");

export const listMonitorsQuery = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(Object.values(MONITOR_STATUS)).optional(),
  paused: booleanQuery.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const listResultsQuery = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    success: booleanQuery.optional(),
  })
  .refine((value) => !value.from || !value.to || value.from < value.to, {
    message: "from must be before to",
    path: ["from"],
  });
