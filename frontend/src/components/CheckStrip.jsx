import { formatDateTime, formatMs } from "../utils/format.js";

export function CheckStrip({ results, count = 60 }) {
  const ordered = [...results].reverse().slice(-count);
  const padding = Math.max(0, count - ordered.length);

  return (
    <div>
      <div className="flex h-10 items-stretch gap-[3px]" role="img" aria-label={`Last ${ordered.length} checks`}>
        {Array.from({ length: padding }).map((_, index) => (
          <span key={`pad-${index}`} className="min-w-0 flex-1 rounded-[2px] bg-sunken" />
        ))}
        {ordered.map((result) => (
          <span
            key={result.id}
            title={`${formatDateTime(result.checkedAt)}: ${result.isSuccess ? `${result.statusCode} in ${formatMs(result.responseTimeMs)}` : result.errorCode || "Failed"}`}
            className={`min-w-0 flex-1 rounded-[2px] ${result.isSuccess ? "bg-up" : "bg-down"}`}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted">
        <span>Older</span>
        <span>Latest</span>
      </div>
    </div>
  );
}
