import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useSelector } from "react-redux";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Pause, Pencil, Play, RefreshCw, Trash2 } from "lucide-react";
import { incidentApi, monitorApi } from "../../api/endpoints.js";
import { selectCurrentOrganization } from "../../app/organizationSlice.js";
import { PageHeader, Panel, StatStrip } from "../../components/layout.jsx";
import { tableClasses } from "../../utils/tableClasses.js";
import { EmptyState, ErrorState, Notice, PageLoader } from "../../components/feedback.jsx";
import { IncidentStatus, MonitorStatus, ResultBadge } from "../../components/StatusBadge.jsx";
import { CheckStrip } from "../../components/CheckStrip.jsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.jsx";
import { Pagination } from "../../components/Pagination.jsx";
import { Button } from "../../components/Button.jsx";
import { inputClass } from "../../components/Field.jsx";
import { useRequest } from "../../utils/useRequest.js";
import { useAction } from "../../utils/useAction.js";
import { can } from "../../utils/roles.js";
import { PERIODS, errorLabel } from "../../utils/monitorOptions.js";
import {
  formatDateTime,
  formatInterval,
  formatMs,
  formatPercent,
  formatShortDate,
  formatTime,
  timeAgo,
  toIsoEnd,
  toIsoStart,
} from "../../utils/format.js";

const axisStyle = { fontSize: 12, fill: "var(--muted)" };
const tooltipStyle = {
  background: "var(--surface)",
  border: "1px solid var(--line)",
  borderRadius: 6,
  fontSize: 12,
  color: "var(--ink)",
};

const bucketLabel = (value, period) => (period === "24h" ? formatTime(value) : formatShortDate(value));

export function MonitorDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const organization = useSelector(selectCurrentOrganization);
  const { pending, run } = useAction();
  const [period, setPeriod] = useState("24h");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [range, setRange] = useState(null);
  const [page, setPage] = useState(1);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [checking, setChecking] = useState(false);

  const monitorRequest = useRequest(() => monitorApi.get(id), id, { intervalMs: 15000 });
  const recent = useRequest(() => monitorApi.results(id, { page: 1, limit: 60 }), id, { intervalMs: 15000 });
  const latestResultId = recent.data?.items[0]?.id ?? "none";
  const analyticsKey = `${range ? `${range.from}|${range.to}` : period}|${latestResultId}`;
  const analytics = useRequest(
    () => monitorApi.analytics(id, range ? { from: range.from, to: range.to } : { period }),
    analyticsKey,
    { intervalMs: 30000 },
  );
  const results = useRequest(() => monitorApi.results(id, { page, limit: 15 }), `${page}`, { intervalMs: 15000 });
  const incidents = useRequest(() => incidentApi.list({ monitorId: id, limit: 5 }), id, { intervalMs: 30000 });

  if (monitorRequest.loading && !monitorRequest.data) return <PageLoader />;
  if (monitorRequest.error) return <ErrorState error={monitorRequest.error} onRetry={monitorRequest.reload} />;

  const { monitor, openIncident } = monitorRequest.data;
  const canWrite = can.writeMonitors(organization.role);
  const canDelete = can.deleteMonitors(organization.role);

  const toggle = async () => {
    const result = await run(
      () => (monitor.isPaused ? monitorApi.resume(id) : monitorApi.pause(id)),
      monitor.isPaused ? "Monitor resumed" : "Monitor paused",
    );
    if (result.ok) monitorRequest.reload();
  };

  const checkNow = async () => {
    setChecking(true);
    const result = await run(() => monitorApi.check(id), "Check completed");
    setChecking(false);
    if (result.ok) {
      results.reload();
      recent.reload();
    }
  };

  const remove = async () => {
    const result = await run(() => monitorApi.remove(id), "Monitor deleted");
    if (result.ok) navigate("/monitors", { replace: true });
  };

  const applyRange = (event) => {
    event.preventDefault();
    if (!custom.from || !custom.to) return;
    setRange({ from: toIsoStart(custom.from), to: toIsoEnd(custom.to) });
  };

  const stats = analytics.data;
  const series = stats
    ? stats.series.map((point) => ({
        ...point,
        label: bucketLabel(point.bucket, range ? "7d" : period),
      }))
    : [];

  return (
    <>
      <PageHeader
        title={monitor.name}
        description={`${monitor.method} ${monitor.url}`}
        actions={
          <>
            <MonitorStatus monitor={monitor} />
            {canWrite ? (
              <>
                <Button onClick={checkNow} loading={checking}>
                  <RefreshCw className="size-4" aria-hidden="true" />
                  Check now
                </Button>
                <Button onClick={toggle} disabled={pending}>
                  {monitor.isPaused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
                  {monitor.isPaused ? "Resume" : "Pause"}
                </Button>
                <Link to={`/monitors/${id}/edit`} className="inline-flex h-9 items-center gap-2 rounded-control border border-line bg-surface px-3.5 text-sm font-medium hover:bg-sunken">
                  <Pencil className="size-4" aria-hidden="true" />
                  Edit
                </Link>
              </>
            ) : null}
            {canDelete ? (
              <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" aria-hidden="true" />
                Delete
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-col gap-6">
        {openIncident ? (
          <Notice tone="error">
            This monitor has an active incident.{" "}
            <Link to={`/incidents/${openIncident.id}`} className="font-medium underline">
              View incident
            </Link>
          </Notice>
        ) : null}

        <Panel title="Latest checks" description={`Every ${formatInterval(monitor.intervalSeconds)}, last ran ${timeAgo(monitor.lastCheckedAt)}`}>
          {recent.loading && !recent.data ? <PageLoader /> : null}
          {recent.data && recent.data.items.length === 0 ? (
            <p className="text-sm text-muted">The first check is queued and will appear here shortly.</p>
          ) : null}
          {recent.data && recent.data.items.length > 0 ? <CheckStrip results={recent.data.items} /> : null}
        </Panel>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div role="tablist" aria-label="Period" className="inline-flex rounded-control border border-line bg-surface p-0.5">
            {PERIODS.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={!range && period === item.value}
                onClick={() => {
                  setRange(null);
                  setPeriod(item.value);
                }}
                className={`h-8 rounded-[5px] px-3 text-sm ${!range && period === item.value ? "bg-accent text-accent-ink" : "text-muted hover:text-ink"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <form onSubmit={applyRange} className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-muted">
              From
              <input type="date" value={custom.from} onChange={(event) => setCustom({ ...custom, from: event.target.value })} className={`${inputClass} mt-1 block`} />
            </label>
            <label className="text-xs text-muted">
              To
              <input type="date" value={custom.to} onChange={(event) => setCustom({ ...custom, to: event.target.value })} className={`${inputClass} mt-1 block`} />
            </label>
            <Button type="submit" disabled={!custom.from || !custom.to}>
              Apply range
            </Button>
          </form>
        </div>

        {analytics.loading && !stats ? <PageLoader /> : null}
        {analytics.error ? <ErrorState error={analytics.error} onRetry={analytics.reload} /> : null}

        {stats ? (
          <>
            <StatStrip
              items={[
                { label: "Uptime", value: formatPercent(stats.uptimePercentage) },
                { label: "Average response", value: formatMs(stats.averageResponseTimeMs), note: `${formatMs(stats.minResponseTimeMs)} min, ${formatMs(stats.maxResponseTimeMs)} max` },
                { label: "Checks", value: stats.totalChecks.toLocaleString() },
                { label: "Failed", value: stats.failedChecks.toLocaleString(), tone: stats.failedChecks ? "text-down" : "", note: `${stats.successfulChecks.toLocaleString()} passed` },
              ]}
            />

            {series.length === 0 ? (
              <Panel>
                <EmptyState title="No checks in this range" description="Pick a longer period or wait for the next check." />
              </Panel>
            ) : (
              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title="Response time">
                  <div className="h-64" role="img" aria-label="Average response time over time">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                        <CartesianGrid stroke="var(--line)" vertical={false} />
                        <XAxis dataKey="label" tick={axisStyle} tickLine={false} axisLine={{ stroke: "var(--line)" }} minTickGap={32} />
                        <YAxis tick={axisStyle} tickLine={false} axisLine={false} unit=" ms" width={84} />
                        <Tooltip contentStyle={tooltipStyle} formatter={(value) => [formatMs(value), "Average"]} labelFormatter={(label, items) => formatDateTime(items[0]?.payload.bucket)} />
                        <Line type="monotone" dataKey="averageResponseTimeMs" stroke="var(--accent)" strokeWidth={2} dot={false} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
                <Panel title="Uptime">
                  <div className="h-64" role="img" aria-label="Uptime percentage over time">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                        <CartesianGrid stroke="var(--line)" vertical={false} />
                        <XAxis dataKey="label" tick={axisStyle} tickLine={false} axisLine={{ stroke: "var(--line)" }} minTickGap={32} />
                        <YAxis tick={axisStyle} tickLine={false} axisLine={false} domain={[0, 100]} unit="%" width={48} />
                        <Tooltip contentStyle={tooltipStyle} formatter={(value) => [formatPercent(value), "Uptime"]} labelFormatter={(label, items) => formatDateTime(items[0]?.payload.bucket)} />
                        <Bar dataKey="uptimePercentage" fill="var(--up)" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
              </div>
            )}
          </>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-3">
          <Panel title="Check history" flush className="lg:col-span-2">
            {results.loading && !results.data ? <PageLoader /> : null}
            {results.error ? <ErrorState error={results.error} onRetry={results.reload} /> : null}
            {results.data && results.data.items.length === 0 ? <EmptyState title="No checks yet" description="Results appear after the first check runs." /> : null}
            {results.data && results.data.items.length > 0 ? (
              <div className={tableClasses.wrap}>
                <table className={tableClasses.table}>
                  <thead className={tableClasses.head}>
                    <tr>
                      <th className={tableClasses.th}>Time</th>
                      <th className={tableClasses.th}>Result</th>
                      <th className={tableClasses.th}>Status</th>
                      <th className={tableClasses.th}>Response</th>
                      <th className={tableClasses.th}>Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.data.items.map((item) => (
                      <tr key={item.id} className={tableClasses.row}>
                        <td className={`${tableClasses.td} whitespace-nowrap`}>
                          {formatDateTime(item.checkedAt)}
                          {item.trigger === "manual" ? <span className="ml-2 text-xs text-muted">manual</span> : null}
                        </td>
                        <td className={tableClasses.td}><ResultBadge isSuccess={item.isSuccess} /></td>
                        <td className={`${tableClasses.td} tabular-nums`}>{item.statusCode ?? "-"}</td>
                        <td className={`${tableClasses.td} tabular-nums`}>{formatMs(item.responseTimeMs)}</td>
                        <td className={`${tableClasses.td} text-muted`}>{errorLabel(item.errorCode) || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {results.data ? <Pagination pagination={results.data.pagination} onChange={setPage} /> : null}
          </Panel>

          <Panel title="Incidents" flush>
            {incidents.loading && !incidents.data ? <PageLoader /> : null}
            {incidents.data && incidents.data.items.length === 0 ? <EmptyState title="No incidents" description="This monitor has not gone down." /> : null}
            {incidents.data && incidents.data.items.length > 0 ? (
              <ul>
                {incidents.data.items.map((incident) => (
                  <li key={incident.id} className="border-b border-line last:border-b-0">
                    <Link to={`/incidents/${incident.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken">
                      <span className="text-sm">{timeAgo(incident.startedAt)}</span>
                      <IncidentStatus status={incident.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </Panel>
        </div>

        <Panel title="Configuration">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {[
              ["Interval", formatInterval(monitor.intervalSeconds)],
              ["Timeout", `${monitor.timeoutMs} ms`],
              ["Expected status", monitor.expectedStatusCodes.join(", ")],
              ["Expected content", monitor.expectedContent || "Not checked"],
              ["Headers", monitor.headers.length ? monitor.headers.map((header) => header.name).join(", ") : "None"],
              ["Next check", monitor.isPaused ? "Paused" : formatDateTime(monitor.nextCheckAt)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="mt-0.5 break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete monitor"
        description={`Delete ${monitor.name}? Its check history and incidents are removed too. This cannot be undone.`}
        confirmLabel="Delete monitor"
        loading={pending}
        onConfirm={remove}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  );
}
