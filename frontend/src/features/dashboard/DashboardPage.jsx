import { useState } from "react";
import { Link } from "react-router";
import { Activity } from "lucide-react";
import { analyticsApi } from "../../api/endpoints.js";
import { PageHeader, Panel, StatStrip } from "../../components/layout.jsx";
import { EmptyState, ErrorState, PageLoader } from "../../components/feedback.jsx";
import { IncidentStatus } from "../../components/StatusBadge.jsx";
import { SelectField } from "../../components/Field.jsx";
import { useRequest } from "../../utils/useRequest.js";
import { PERIODS, errorLabel } from "../../utils/monitorOptions.js";
import { formatDuration, formatMs, formatPercent, timeAgo } from "../../utils/format.js";

const uptimeTone = (value) => {
  if (value === null || value === undefined) return "";
  if (value >= 99.9) return "text-up";
  if (value >= 99) return "text-warn";
  return "text-down";
};

export function DashboardPage() {
  const [period, setPeriod] = useState("24h");
  const { data, error, loading, reload } = useRequest(() => analyticsApi.dashboard({ period }), period, { intervalMs: 30000 });

  const header = (
    <PageHeader
      title="Dashboard"
      description="Health of every monitor in this organization."
      actions={
        <SelectField
          aria-label="Period"
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
          options={PERIODS}
        />
      }
    />
  );

  if (loading && !data) return <>{header}<PageLoader /></>;
  if (error) return <>{header}<ErrorState error={error} onRetry={reload} /></>;

  const { monitors, checks, openIncidents, uptimePercentage, averageResponseTimeMs, recentIncidents, slowestMonitors } = data;

  if (monitors.total === 0) {
    return (
      <>
        {header}
        <Panel>
          <EmptyState
            icon={Activity}
            title="No monitors yet"
            description="Add your first monitor and results will show up here within a minute."
            action={
              <Link to="/monitors/new" className="inline-flex h-9 items-center rounded-control bg-accent px-3.5 text-sm font-medium text-accent-ink">
                Add a monitor
              </Link>
            }
          />
        </Panel>
      </>
    );
  }

  return (
    <>
      {header}
      <div className="flex flex-col gap-6">
        <StatStrip
          items={[
            { label: "Uptime", value: formatPercent(uptimePercentage), tone: uptimeTone(uptimePercentage) },
            { label: "Average response", value: formatMs(averageResponseTimeMs) },
            { label: "Checks", value: checks.total.toLocaleString(), note: `${checks.failed.toLocaleString()} failed` },
            { label: "Open incidents", value: openIncidents, tone: openIncidents ? "text-down" : "" },
          ]}
        />

        <Panel title="Monitors" flush>
          <dl className="grid grid-cols-2 sm:grid-cols-5">
            {[
              ["Total", monitors.total, ""],
              ["Up", monitors.up, "text-up"],
              ["Down", monitors.down, monitors.down ? "text-down" : ""],
              ["Paused", monitors.paused, ""],
              ["Pending", monitors.unknown, ""],
            ].map(([label, value, tone]) => (
              <div key={label} className="border-b border-line px-4 py-3 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className={`mt-0.5 text-lg font-semibold ${tone}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Recent incidents" flush actions={<Link to="/incidents" className="text-sm text-accent hover:underline">View all</Link>}>
            {recentIncidents.length === 0 ? (
              <EmptyState title="No incidents" description="Nothing has gone down in this period." />
            ) : (
              <ul>
                {recentIncidents.map((incident) => (
                  <li key={incident.id} className="border-b border-line last:border-b-0">
                    <Link to={`/incidents/${incident.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{incident.monitorName}</span>
                        <span className="block truncate text-xs text-muted">
                          {errorLabel(incident.lastErrorCode) || "Failed checks"} - {timeAgo(incident.startedAt)} - {formatDuration(incident.durationSeconds)}
                        </span>
                      </span>
                      <IncidentStatus status={incident.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Slowest monitors" flush>
            {slowestMonitors.length === 0 ? (
              <EmptyState title="No data yet" description="Response times appear after the first checks run." />
            ) : (
              <ul>
                {slowestMonitors.map((monitor) => (
                  <li key={monitor.monitorId} className="border-b border-line last:border-b-0">
                    <Link to={`/monitors/${monitor.monitorId}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                      <span className="truncate text-sm font-medium">{monitor.name}</span>
                      <span className="shrink-0 text-sm tabular-nums text-muted">{formatMs(monitor.averageResponseTimeMs)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
