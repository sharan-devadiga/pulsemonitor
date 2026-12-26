export const formatDateTime = (value) => {
  if (!value) return "Never";
  return new Date(value).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const formatShortDate = (value) =>
  new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export const formatTime = (value) =>
  new Date(value).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

export const timeAgo = (value) => {
  if (!value) return "Never";
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 45) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} d ago`;
};

export const formatDuration = (totalSeconds) => {
  if (totalSeconds === null || totalSeconds === undefined) return "-";
  const seconds = Math.max(0, Math.round(totalSeconds));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
};

export const formatMs = (value) =>
  value === null || value === undefined ? "-" : `${Math.round(value)} ms`;

export const formatPercent = (value) =>
  value === null || value === undefined ? "-" : `${Number(value).toFixed(2)}%`;

export const formatInterval = (seconds) => {
  if (seconds < 3600) return `${seconds / 60} min`;
  return `${seconds / 3600} h`;
};

export const toIsoStart = (dateString) => new Date(`${dateString}T00:00:00`).toISOString();
export const toIsoEnd = (dateString) => new Date(`${dateString}T23:59:59`).toISOString();
