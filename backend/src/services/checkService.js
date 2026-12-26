import { ERROR_CODE, METHODS_WITH_BODY } from "../config/constants.js";
import { decrypt } from "../helper/crypto.js";
import { classifyError, safeRequest } from "../utils/safeHttpClient.js";

const messages = {
  [ERROR_CODE.TIMEOUT]: "The request timed out",
  [ERROR_CODE.DNS_ERROR]: "The hostname could not be resolved",
  [ERROR_CODE.CONNECTION_ERROR]: "The connection failed",
  [ERROR_CODE.TLS_ERROR]: "The TLS handshake or certificate check failed",
  [ERROR_CODE.CONTENT_MISMATCH]: "The response did not contain the expected content",
  [ERROR_CODE.BLOCKED_DESTINATION]: "The destination is not allowed",
  [ERROR_CODE.TOO_MANY_REDIRECTS]: "The request was redirected too many times",
  [ERROR_CODE.RESPONSE_TOO_LARGE]: "The response was too large",
  [ERROR_CODE.REQUEST_FAILED]: "The request failed",
};

const failure = (errorCode, extra = {}) => ({
  isSuccess: false,
  statusCode: null,
  responseTimeMs: null,
  errorCode,
  errorMessage: extra.message || messages[errorCode],
  ...extra.result,
});

const toHeaderMap = (headers = [], body) => {
  const map = { "user-agent": "PulseMonitor/1.0", accept: "*/*" };
  for (const header of headers) map[header.name.toLowerCase()] = header.value;
  if (body && !map["content-type"]) {
    const trimmed = body.trim();
    map["content-type"] = trimmed.startsWith("{") || trimmed.startsWith("[") ? "application/json" : "text/plain";
  }
  return map;
};

export const buildCheckInput = (monitor) => ({
  url: monitor.url,
  method: monitor.method,
  requestBody: monitor.requestBody,
  timeoutMs: monitor.timeoutMs,
  expectedStatusCodes: monitor.expectedStatusCodes,
  expectedContent: monitor.expectedContent,
  headers: (monitor.MonitorHeaders || []).map((header) => ({
    name: header.headerName,
    value: decrypt(header.headerValueEncrypted),
  })),
});

export const runCheck = async (input, overrides = {}) => {
  const {
    url,
    method = "GET",
    headers = [],
    requestBody = null,
    timeoutMs,
    expectedStatusCodes = [200],
    expectedContent = null,
  } = input;

  const sendsBody = Boolean(requestBody) && METHODS_WITH_BODY.includes(method);
  const checkedAt = new Date();

  try {
    const response = await safeRequest(
      {
        url,
        method,
        headers: toHeaderMap(headers, sendsBody ? requestBody : null),
        body: sendsBody ? requestBody : undefined,
        timeoutMs,
        readBody: Boolean(expectedContent) && method !== "HEAD",
        noFollowStatuses: expectedStatusCodes,
      },
      overrides,
    );

    const base = { statusCode: response.statusCode, responseTimeMs: response.responseTimeMs, checkedAt };

    if (!expectedStatusCodes.includes(response.statusCode)) {
      return {
        isSuccess: false,
        ...base,
        errorCode: ERROR_CODE.STATUS_MISMATCH,
        errorMessage: `Unexpected status code ${response.statusCode}`,
      };
    }

    if (expectedContent && !(response.body ?? "").includes(expectedContent)) {
      return {
        isSuccess: false,
        ...base,
        errorCode: ERROR_CODE.CONTENT_MISMATCH,
        errorMessage: messages[ERROR_CODE.CONTENT_MISMATCH],
      };
    }

    return { isSuccess: true, ...base, errorCode: null, errorMessage: null };
  } catch (error) {
    const checkError = classifyError(error);
    return { ...failure(checkError.code), checkedAt };
  }
};
