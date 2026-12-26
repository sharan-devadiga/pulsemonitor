import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import { Button } from "./Button.jsx";
import { errorMessage } from "../utils/errors.js";

export function PageLoader({ label = "Loading" }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      {label}
    </div>
  );
}

export function EmptyState({ title, description, action, icon: Icon = Inbox }) {
  return (
    <div className="flex flex-col items-start gap-3 px-6 py-12 sm:items-center sm:text-center">
      <Icon className="size-6 text-muted" aria-hidden="true" />
      <div>
        <p className="font-medium">{title}</p>
        {description ? <p className="mt-1 max-w-sm text-sm text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 px-6 py-12 sm:items-center sm:text-center">
      <AlertTriangle className="size-6 text-down" aria-hidden="true" />
      <div>
        <p className="font-medium">Could not load this page</p>
        <p className="mt-1 max-w-sm text-sm text-muted">{errorMessage(error)}</p>
      </div>
      {onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
    </div>
  );
}

export function Notice({ tone = "info", children }) {
  const tones = {
    info: "border-line bg-sunken text-ink",
    error: "border-down/40 bg-down-bg text-down",
    success: "border-up/40 bg-up-bg text-up",
    warn: "border-warn/40 bg-warn-bg text-warn",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-control border px-3 py-2 text-sm ${tones[tone]}`}>
      {children}
    </div>
  );
}
