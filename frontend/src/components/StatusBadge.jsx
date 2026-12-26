const monitorStyles = {
  up: { label: "Up", className: "bg-up-bg text-up", dot: "bg-up" },
  down: { label: "Down", className: "bg-down-bg text-down", dot: "bg-down" },
  unknown: { label: "Pending", className: "bg-idle-bg text-idle", dot: "bg-idle" },
  paused: { label: "Paused", className: "bg-warn-bg text-warn", dot: "bg-warn" },
};

const incidentStyles = {
  open: { label: "Open", className: "bg-down-bg text-down", dot: "bg-down" },
  investigating: { label: "Investigating", className: "bg-warn-bg text-warn", dot: "bg-warn" },
  resolved: { label: "Resolved", className: "bg-up-bg text-up", dot: "bg-up" },
};

const notificationStyles = {
  pending: monitorStyles.paused,
  sent: { label: "Sent", className: "bg-up-bg text-up", dot: "bg-up" },
  failed: { label: "Failed", className: "bg-down-bg text-down", dot: "bg-down" },
};

function Badge({ style }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${style.className}`}>
      <span className={`size-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {style.label}
    </span>
  );
}

export function MonitorStatus({ monitor }) {
  const key = monitor.isPaused ? "paused" : monitor.status;
  return <Badge style={monitorStyles[key] || monitorStyles.unknown} />;
}

export function IncidentStatus({ status }) {
  return <Badge style={incidentStyles[status] || incidentStyles.open} />;
}

export function NotificationStatus({ status }) {
  return <Badge style={notificationStyles[status] || notificationStyles.pending} />;
}

export function ResultBadge({ isSuccess }) {
  return <Badge style={isSuccess ? monitorStyles.up : monitorStyles.down} />;
}
