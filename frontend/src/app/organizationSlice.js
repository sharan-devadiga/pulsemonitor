import { createSlice } from "@reduxjs/toolkit";
import { bootstrapSession, logout, sessionEnded, sessionStarted } from "./authSlice.js";

const STORAGE_KEY = "pulse.organizationId";

const readStored = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};

export const storeOrganizationId = (id) => {
  try {
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
};

const pickCurrent = (organizations, preferred) => {
  const ids = organizations.map((item) => item.id);
  const stored = readStored();
  if (preferred && ids.includes(preferred)) return preferred;
  if (stored && ids.includes(stored)) return stored;
  return ids[0] || null;
};

const organizationSlice = createSlice({
  name: "organization",
  initialState: { items: [], currentId: null },
  reducers: {
    setOrganizations: (state, action) => {
      state.items = action.payload;
      if (!state.items.some((item) => item.id === state.currentId)) {
        state.currentId = state.items[0]?.id || null;
        storeOrganizationId(state.currentId);
      }
    },
    selectOrganization: (state, action) => {
      state.currentId = action.payload;
      storeOrganizationId(action.payload);
    },
    organizationRenamed: (state, action) => {
      const target = state.items.find((item) => item.id === action.payload.id);
      if (target) target.name = action.payload.name;
    },
  },
  extraReducers: (builder) => {
    const hydrate = (state, payload, preferred) => {
      state.items = payload.organizations;
      state.currentId = pickCurrent(payload.organizations, preferred);
      storeOrganizationId(state.currentId);
    };
    builder
      .addCase(bootstrapSession.fulfilled, (state, action) => {
        hydrate(state, action.payload, action.payload.lastOrganizationId);
      })
      .addCase(sessionStarted, (state, action) => {
        hydrate(state, action.payload, action.payload.lastOrganizationId);
      })
      .addCase(logout.fulfilled, () => ({ items: [], currentId: null }))
      .addCase(sessionEnded, () => ({ items: [], currentId: null }));
  },
});

export const { setOrganizations, selectOrganization, organizationRenamed } = organizationSlice.actions;
export default organizationSlice.reducer;

export const selectCurrentOrganization = (state) =>
  state.organization.items.find((item) => item.id === state.organization.currentId) || null;
