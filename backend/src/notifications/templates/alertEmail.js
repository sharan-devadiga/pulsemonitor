import { env } from "../../config/env.js";
import { NOTIFICATION_EVENT } from "../../config/constants.js";
import { escapeHtml, singleLine } from "./escape.js";

const formatTime = (value) =>
  new Date(value).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");

const formatDuration = (seconds) => {
  const total = Math.max(0, Math.round(seconds));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (!parts.length || rest) parts.push(`${rest}s`);
  return parts.join(" ");
};

const headlines = {
  [NOTIFICATION_EVENT.MONITOR_DOWN]: (name) => ({
    subject: `[Down] ${name} is down`,
    heading: `${name} is down`,
    intro: "PulseMonitor detected that this monitor is failing its checks.",
  }),
  [NOTIFICATION_EVENT.MONITOR_RECOVERED]: (name) => ({
    subject: `[Recovered] ${name} is back up`,
    heading: `${name} is back up`,
    intro: "This monitor is passing its checks again and the incident was closed.",
  }),
  [NOTIFICATION_EVENT.INCIDENT_RESOLVED]: (name) => ({
    subject: `[Resolved] Incident on ${name} was resolved`,
    heading: `Incident on ${name} was resolved`,
    intro: "A team member marked this incident as resolved.",
  }),
};

export const buildAlertEmail = ({ eventType, monitor, incident }) => {
  const build = headlines[eventType];
  if (!build) throw new Error(`Unknown notification event: ${eventType}`);

  const name = singleLine(monitor.name);
  const { subject, heading, intro } = build(name);
  const link = `${env.frontendUrl}/incidents/${incident.id}`;

  const rows = [
    ["Monitor", name],
    ["URL", monitor.url],
    ["Started", formatTime(incident.startedAt)],
  ];

  if (incident.lastErrorCode) rows.push(["Error", incident.lastErrorCode]);

  if (incident.resolvedAt) {
    rows.push(["Resolved", formatTime(incident.resolvedAt)]);
    rows.push([
      "Duration",
      formatDuration((new Date(incident.resolvedAt) - new Date(incident.startedAt)) / 1000),
    ]);
  }

  if (eventType === NOTIFICATION_EVENT.INCIDENT_RESOLVED && incident.resolutionNote) {
    rows.push(["Note", incident.resolutionNote]);
  }

  const text = [
    heading,
    "",
    intro,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    `View the incident: ${link}`,
  ].join("\n");

  const htmlRows = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:4px 16px 4px 0;color:#555">${escapeHtml(label)}</td><td style="padding:4px 0">${escapeHtml(value)}</td></tr>`,
    )
    .join("");

  const html = [
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#111">',
    `<h2 style="margin:0 0 12px">${escapeHtml(heading)}</h2>`,
    `<p style="margin:0 0 16px">${escapeHtml(intro)}</p>`,
    `<table style="border-collapse:collapse">${htmlRows}</table>`,
    `<p style="margin:16px 0 0"><a href="${escapeHtml(link)}">View the incident</a></p>`,
    "</div>",
  ].join("");

  return { subject, text, html };
};
