import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { dismissToast } from "../app/toastSlice.js";

function Toast({ toast }) {
  const dispatch = useDispatch();

  useEffect(() => {
    const timer = setTimeout(() => dispatch(dismissToast(toast.id)), toast.tone === "error" ? 7000 : 4000);
    return () => clearTimeout(timer);
  }, [dispatch, toast.id, toast.tone]);

  const Icon = toast.tone === "error" ? CircleAlert : CheckCircle2;
  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      className="flex items-start gap-3 rounded-control border border-line bg-surface px-3.5 py-3 text-sm"
    >
      <Icon className={`mt-0.5 size-4 shrink-0 ${toast.tone === "error" ? "text-down" : "text-up"}`} aria-hidden="true" />
      <p className="flex-1">{toast.message}</p>
      <button type="button" aria-label="Dismiss" onClick={() => dispatch(dismissToast(toast.id))} className="text-muted hover:text-ink">
        <X className="size-4" />
      </button>
    </div>
  );
}

export function Toaster() {
  const items = useSelector((state) => state.toast.items);
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:w-96">
      {items.map((toast) => (
        <div key={toast.id} className="pointer-events-auto">
          <Toast toast={toast} />
        </div>
      ))}
    </div>
  );
}
