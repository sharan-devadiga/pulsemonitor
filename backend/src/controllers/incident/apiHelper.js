import { User } from "../../model/index.js";

const secondsBetween = (start, end) => Math.max(0, Math.round((end.getTime() - start.getTime()) / 1000));

export const loadPeople = async (incidents) => {
  const ids = [...new Set(incidents.flatMap((incident) => [incident.acknowledgedBy, incident.resolvedBy]).filter(Boolean))];
  if (!ids.length) return new Map();
  const users = await User.findAll({ where: { id: ids }, attributes: ["id", "name"] });
  return new Map(users.map((user) => [user.id, { id: user.id, name: user.name }]));
};

export const formatIncident = (incident, people = new Map()) => ({
  id: incident.id,
  monitorId: incident.monitorId,
  monitorName: incident.Monitor ? incident.Monitor.name : null,
  monitorUrl: incident.Monitor ? incident.Monitor.url : null,
  status: incident.status,
  title: incident.title,
  startedAt: incident.startedAt,
  resolvedAt: incident.resolvedAt,
  durationSeconds: secondsBetween(incident.startedAt, incident.resolvedAt ?? new Date()),
  resolutionType: incident.resolutionType,
  resolutionNote: incident.resolutionNote,
  lastErrorCode: incident.lastErrorCode,
  failedChecks: incident.failedChecks,
  acknowledgedBy: people.get(incident.acknowledgedBy) ?? null,
  resolvedBy: people.get(incident.resolvedBy) ?? null,
});

export const buildTimeline = (incident, people) => {
  const timeline = [{ type: "started", at: incident.startedAt, message: incident.title }];

  if (incident.acknowledgedBy) {
    const person = people.get(incident.acknowledgedBy);
    timeline.push({
      type: "acknowledged",
      at: incident.acknowledgedAt,
      message: person ? `Investigation started by ${person.name}` : "Investigation started",
    });
  }

  if (incident.resolvedAt) {
    const person = people.get(incident.resolvedBy);
    const message =
      incident.resolutionType === "auto"
        ? "Resolved automatically after the monitor recovered"
        : `Resolved manually${person ? ` by ${person.name}` : ""}`;
    timeline.push({ type: "resolved", at: incident.resolvedAt, message });
  }

  return timeline.sort((a, b) => a.at - b.at);
};
