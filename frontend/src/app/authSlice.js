import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { authApi } from "../api/endpoints.js";
import { authBare } from "../api/client.js";

export const bootstrapSession = createAsyncThunk("auth/bootstrap", async () => {
  await authBare.refresh();
  return authApi.me();
});

export const logout = createAsyncThunk("auth/logout", async () => {
  await authApi.logout().catch(() => null);
  return null;
});

const authSlice = createSlice({
  name: "auth",
  initialState: { status: "loading", accessToken: null, user: null },
  reducers: {
    tokenRefreshed: (state, action) => {
      state.accessToken = action.payload;
    },
    sessionEnded: (state) => {
      state.accessToken = null;
      state.user = null;
      state.status = "anonymous";
    },
    sessionStarted: (state, action) => {
      state.accessToken = action.payload.accessToken;
      state.user = action.payload.user;
      state.status = "authenticated";
    },
    profileUpdated: (state, action) => {
      state.user = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(bootstrapSession.fulfilled, (state, action) => {
        state.user = action.payload.user;
        state.status = "authenticated";
      })
      .addCase(bootstrapSession.rejected, (state) => {
        state.accessToken = null;
        state.user = null;
        state.status = "anonymous";
      })
      .addCase(logout.fulfilled, (state) => {
        state.accessToken = null;
        state.user = null;
        state.status = "anonymous";
      });
  },
});

export const { tokenRefreshed, sessionEnded, sessionStarted, profileUpdated } = authSlice.actions;
export default authSlice.reducer;
