import axios from "axios";
import { ApiError } from "../utils/errors.js";
import { readCsrfToken } from "../utils/csrf.js";

const baseURL = import.meta.env.VITE_API_URL || "/api/v1";

export const http = axios.create({ baseURL, withCredentials: true });
const bare = axios.create({ baseURL, withCredentials: true });

let storeRef = null;
let refreshPromise = null;
let handlers = { onToken: () => {}, onLogout: () => {} };

export const connectClient = (store, callbacks) => {
  storeRef = store;
  handlers = callbacks;
};

const normalizeError = (error) => {
  const body = error.response?.data;
  if (body && typeof body === "object" && "responseCode" in body) {
    return new ApiError({
      status: body.responseCode,
      message: body.responseMessage,
      errors: body.responseData?.errors || [],
    });
  }
  if (error.response) {
    return new ApiError({ status: error.response.status, message: "Request failed" });
  }
  return new ApiError({ status: 0, message: "Cannot reach the server. Check your connection." });
};

export const refreshAccessToken = () => {
  if (!refreshPromise) {
    refreshPromise = bare
      .post("/auth/refresh", null, { headers: { "X-CSRF-Token": readCsrfToken() } })
      .then((response) => {
        const token = response.data.responseData.accessToken;
        handlers.onToken(token);
        return token;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

http.interceptors.request.use((config) => {
  const state = storeRef?.getState();
  if (state?.auth.accessToken) {
    config.headers.Authorization = `Bearer ${state.auth.accessToken}`;
  }
  if (state?.organization.currentId) {
    config.headers["X-Organization-Id"] = state.organization.currentId;
  }
  return config;
});

const skipRefresh = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/reset-password", "/auth/forgot-password"];

http.interceptors.response.use(
  (response) => response.data.responseData,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;

    if (status === 401 && original && !original._retried && !skipRefresh.includes(original.url)) {
      original._retried = true;
      try {
        const token = await refreshAccessToken();
        original.headers.Authorization = `Bearer ${token}`;
        return http(original);
      } catch {
        handlers.onLogout();
        throw normalizeError(error);
      }
    }

    throw normalizeError(error);
  },
);

export const authBare = {
  refresh: refreshAccessToken,
};
