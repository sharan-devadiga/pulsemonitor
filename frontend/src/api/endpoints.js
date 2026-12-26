import { http } from "./client.js";
import { readCsrfToken } from "../utils/csrf.js";

const csrf = () => ({ headers: { "X-CSRF-Token": readCsrfToken() } });

const clean = (params = {}) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => value !== "" && value !== undefined && value !== null));

export const authApi = {
  register: (body) => http.post("/auth/register", body),
  login: (body) => http.post("/auth/login", body),
  me: () => http.get("/auth/me"),
  updateProfile: (body) => http.patch("/auth/me", body),
  logout: () => http.post("/auth/logout", null, csrf()),
  logoutAll: () => http.post("/auth/logout-all", null, csrf()),
  forgotPassword: (body) => http.post("/auth/forgot-password", body),
  resetPassword: (body) => http.post("/auth/reset-password", body),
  changePassword: (body) => http.post("/auth/change-password", body),
  deactivate: (body) => http.post("/auth/deactivate", body),
};

export const organizationApi = {
  list: () => http.get("/organizations"),
  create: (body) => http.post("/organizations", body),
  switchTo: (organizationId) => http.post("/organizations/switch", { organizationId }),
  current: () => http.get("/organizations/current"),
  update: (body) => http.patch("/organizations/current", body),
  remove: (body) => http.delete("/organizations/current", { data: body }),
  leave: () => http.post("/organizations/current/leave"),
  members: () => http.get("/organizations/current/members"),
  updateMember: (userId, body) => http.patch(`/organizations/current/members/${userId}`, body),
  removeMember: (userId) => http.delete(`/organizations/current/members/${userId}`),
  invitations: () => http.get("/organizations/current/invitations"),
  invite: (body) => http.post("/organizations/current/invitations", body),
  revokeInvitation: (id) => http.delete(`/organizations/current/invitations/${id}`),
  acceptInvitation: (token) => http.post("/invitations/accept", { token }),
};

export const monitorApi = {
  list: (params) => http.get("/monitors", { params: clean(params) }),
  get: (id) => http.get(`/monitors/${id}`),
  create: (body) => http.post("/monitors", body),
  update: (id, body) => http.patch(`/monitors/${id}`, body),
  remove: (id) => http.delete(`/monitors/${id}`),
  pause: (id) => http.post(`/monitors/${id}/pause`),
  resume: (id) => http.post(`/monitors/${id}/resume`),
  test: (body) => http.post("/monitors/test", body),
  check: (id) => http.post(`/monitors/${id}/check`),
  results: (id, params) => http.get(`/monitors/${id}/results`, { params: clean(params) }),
  analytics: (id, params) => http.get(`/monitors/${id}/analytics`, { params: clean(params) }),
};

export const incidentApi = {
  list: (params) => http.get("/incidents", { params: clean(params) }),
  get: (id) => http.get(`/incidents/${id}`),
  acknowledge: (id) => http.post(`/incidents/${id}/acknowledge`),
  resolve: (id, body) => http.post(`/incidents/${id}/resolve`, body),
};

export const analyticsApi = {
  dashboard: (params) => http.get("/analytics/dashboard", { params: clean(params) }),
};

export const notificationApi = {
  preferences: () => http.get("/notifications/preferences"),
  updatePreferences: (body) => http.put("/notifications/preferences", body),
  logs: (params) => http.get("/notifications/logs", { params: clean(params) }),
};
