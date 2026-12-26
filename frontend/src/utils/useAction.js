import { useCallback, useState } from "react";
import { useDispatch } from "react-redux";
import { pushToast } from "../app/toastSlice.js";
import { errorMessage } from "./errors.js";

export const useAction = () => {
  const dispatch = useDispatch();
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async (task, successMessage) => {
      setPending(true);
      try {
        const result = await task();
        if (successMessage) dispatch(pushToast(successMessage));
        return { ok: true, result };
      } catch (error) {
        dispatch(pushToast(errorMessage(error), "error"));
        return { ok: false, error };
      } finally {
        setPending(false);
      }
    },
    [dispatch],
  );

  return { pending, run };
};
