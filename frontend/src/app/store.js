import { configureStore } from "@reduxjs/toolkit";
import authReducer, { sessionEnded, tokenRefreshed } from "./authSlice.js";
import organizationReducer from "./organizationSlice.js";
import toastReducer from "./toastSlice.js";
import { connectClient } from "../api/client.js";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    organization: organizationReducer,
    toast: toastReducer,
  },
});

connectClient(store, {
  onToken: (token) => store.dispatch(tokenRefreshed(token)),
  onLogout: () => store.dispatch(sessionEnded()),
});
