import { createSlice, nanoid } from "@reduxjs/toolkit";

const toastSlice = createSlice({
  name: "toast",
  initialState: { items: [] },
  reducers: {
    pushToast: {
      reducer: (state, action) => {
        state.items.push(action.payload);
      },
      prepare: (message, tone = "success") => ({ payload: { id: nanoid(), message, tone } }),
    },
    dismissToast: (state, action) => {
      state.items = state.items.filter((item) => item.id !== action.payload);
    },
  },
});

export const { pushToast, dismissToast } = toastSlice.actions;
export default toastSlice.reducer;
