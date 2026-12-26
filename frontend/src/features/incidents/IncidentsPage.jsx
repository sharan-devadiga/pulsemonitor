import { Link, useSearchParams } from "react-router";
import { ShieldCheck } from "lucide-react";
import { incidentApi, monitorApi } from "../../api/endpoints.js";
import { PageHeader, Panel } from "../../components/layout.jsx";
import { tableClasses } from "../../utils/tableClasses.js";
import { EmptyState, ErrorState, PageLoader } from "../../components/feedback.jsx";
import { IncidentStatus } from "../../components/StatusBadge.jsx";
import { Pagination } from "../../components/Pagination.jsx";
import { inputClass, SelectField } from "../../components/Field.jsx";
import { useRequest } from "../../utils/useRequest.js";
import { errorLabel } from "../../utils/monitorOptions.js";
import { formatDateTime, formatDuration, toIsoEnd, toIsoStart } from "../../utils/format.js";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "open", label: "Open" },
  { value: "investigating", label: "Investigating" },
  { value: "resolved", label: "Resolved" },
];

export function IncidentsPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get("page")) || 1;
  const status = params.get("status") || "";
  const monitorId = params.get("monitorId") || "";
  const from = params.get("from") || "";
  const to = params.get("to") || "";

  const update = (key, value) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.delete("page");
      return next;
    });

  const monitors = useRequest(() => monitorApi.list({ limit: 100 }));
  const { data, error, loading, reload } = useRequest(
    () =>
      incidentApi.list({
        page,
        limit: 20,
        status,
        monitorId,
        from: from ? toIsoStart(from) : "",
        to: to ? toIsoEnd(to) : "",
      }),
    `${page}|${status}|${monitorId}|${from}|${to}`,
    { intervalMs: 30000 },
  );

  const monitorOptions = [
    { value: "", label: "All monitors" },
    ...(monitors.data ? monitors.data.items.map((monitor) => ({ value: monitor.id, label: monitor.name })) : []),
  ];
  const filtered = Boolean(status || monitorId || from || to);

  return (
    <>
      <PageHeader title="Incidents" description="Outages detected by your monitors, newest first." />

      <Panel flush>
        <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField aria-label="Status" value={status} onChange={(event) => update("status", event.target.value)} options={STATUS_OPTIONS} />
          <SelectField aria-label="Monitor" value={monitorId} onChange={(event) => update("monitorId", event.target.value)} options={monitorOptions} />
          <input type="date" aria-label="Started from" value={from} onChange={(event) => update("from", event.target.value)} className={inputClass} />
          <input type="date" aria-label="Started until" value={to} onChange={(event) => update("to", event.target.value)} className={inputClass} />
        </div>

        {loading && !data ? <PageLoader /> : null}
        {error ? <ErrorState error={error} onRetry={reload} /> : null}
        {data && data.items.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={filtered ? "No incidents match your filters" : "No incidents"}
            description={filtered ? "Try clearing a filter." : "When a monitor goes down it will be listed here."}
          />
        ) : null}

        {data && data.items.length > 0 ? (
          <div className={tableClasses.wrap}>
            <table className={tableClasses.table}>
              <thead className={tableClasses.head}>
                <tr>
                  <th className={tableClasses.th}>Monitor</th>
                  <th className={tableClasses.th}>Status</th>
                  <th className={tableClasses.th}>Started</th>
                  <th className={tableClasses.th}>Duration</th>
                  <th className={tableClasses.th}>Cause</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((incident) => (
                  <tr key={incident.id} className={tableClasses.row}>
                    <td className={tableClasses.td}>
                      <Link to={`/incidents/${incident.id}`} className="font-medium hover:underline">
                        {incident.monitorName}
                      </Link>
                    </td>
                    <td className={tableClasses.td}><IncidentStatus status={incident.status} /></td>
                    <td className={`${tableClasses.td} whitespace-nowrap`}>{formatDateTime(incident.startedAt)}</td>
                    <td className={tableClasses.td}>{formatDuration(incident.durationSeconds)}</td>
                    <td className={`${tableClasses.td} text-muted`}>{errorLabel(incident.lastErrorCode) || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {data ? <Pagination pagination={data.pagination} onChange={(next) => update("page", String(next))} /> : null}
      </Panel>
    </>
  );
}
