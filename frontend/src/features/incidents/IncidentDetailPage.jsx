import { useState } from "react";
import { Link, useParams } from "react-router";
import { useSelector } from "react-redux";
import { selectCurrentOrganization } from "../../app/organizationSlice.js";
import { incidentApi } from "../../api/endpoints.js";
import { PageHeader, Panel } from "../../components/layout.jsx";
import { tableClasses } from "../../utils/tableClasses.js";
import { EmptyState, ErrorState, PageLoader } from "../../components/feedback.jsx";
import { IncidentStatus } from "../../components/StatusBadge.jsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.jsx";
import { Button } from "../../components/Button.jsx";
import { TextAreaField } from "../../components/Field.jsx";
import { useRequest } from "../../utils/useRequest.js";
import { useAction } from "../../utils/useAction.js";
import { can } from "../../utils/roles.js";
import { errorLabel } from "../../utils/monitorOptions.js";
import { formatDateTime, formatDuration, formatMs } from "../../utils/format.js";

const timelineDot = { started: "bg-down", acknowledged: "bg-warn", resolved: "bg-up" };

export function IncidentDetailPage() {
  const { id } = useParams();
  const organization = useSelector(selectCurrentOrganization);
  const { data, error, loading, reload } = useRequest(() => incidentApi.get(id), id, { intervalMs: 30000 });
  const { pending, run } = useAction();
  const [resolving, setResolving] = useState(false);
  const [note, setNote] = useState("");

  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const { incident, timeline, failedResults } = data;
  const canHandle = can.handleIncidents(organization.role);

  const acknowledge = async () => {
    const result = await run(() => incidentApi.acknowledge(id), "Investigation started");
    if (result.ok) reload();
  };

  const resolve = async () => {
    const body = note.trim() ? { note: note.trim() } : {};
    const result = await run(() => incidentApi.resolve(id, body), "Incident resolved");
    if (result.ok) {
      setResolving(false);
      setNote("");
      reload();
    }
  };

  return (
    <>
      <PageHeader
        title={incident.title}
        description={`Started ${formatDateTime(incident.startedAt)}`}
        actions={
          <>
            <IncidentStatus status={incident.status} />
            {canHandle && incident.status === "open" ? (
              <Button onClick={acknowledge} disabled={pending}>
                Start investigating
              </Button>
            ) : null}
            {canHandle && incident.status !== "resolved" ? (
              <Button variant="primary" onClick={() => setResolving(true)}>
                Resolve
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Panel title="Failed checks" flush>
            {failedResults.length === 0 ? (
              <EmptyState title="No failed checks recorded" />
            ) : (
              <div className={tableClasses.wrap}>
                <table className={tableClasses.table}>
                  <thead className={tableClasses.head}>
                    <tr>
                      <th className={tableClasses.th}>Time</th>
                      <th className={tableClasses.th}>Status</th>
                      <th className={tableClasses.th}>Response</th>
                      <th className={tableClasses.th}>Cause</th>
                    </tr>
                  </thead>
                  <tbody>
                    {failedResults.map((item) => (
                      <tr key={item.id} className={tableClasses.row}>
                        <td className={`${tableClasses.td} whitespace-nowrap`}>{formatDateTime(item.checkedAt)}</td>
                        <td className={`${tableClasses.td} tabular-nums`}>{item.statusCode ?? "-"}</td>
                        <td className={`${tableClasses.td} tabular-nums`}>{formatMs(item.responseTimeMs)}</td>
                        <td className={tableClasses.td}>{errorLabel(item.errorCode) || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <div className="flex flex-col gap-6">
          <Panel title="Details">
            <dl className="flex flex-col gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Monitor</dt>
                <dd>
                  <Link to={`/monitors/${incident.monitorId}`} className="font-medium text-accent hover:underline">
                    {incident.monitorName}
                  </Link>
                  <p className="break-all text-xs text-muted">{incident.monitorUrl}</p>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Duration</dt>
                <dd>{formatDuration(incident.durationSeconds)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Failed checks</dt>
                <dd>{incident.failedChecks}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Last error</dt>
                <dd>{errorLabel(incident.lastErrorCode) || "-"}</dd>
              </div>
              {incident.resolutionNote ? (
                <div>
                  <dt className="text-xs text-muted">Resolution note</dt>
                  <dd className="whitespace-pre-wrap">{incident.resolutionNote}</dd>
                </div>
              ) : null}
            </dl>
          </Panel>

          <Panel title="Timeline">
            <ol className="flex flex-col gap-4">
              {timeline.map((entry) => (
                <li key={`${entry.type}-${entry.at}`} className="flex gap-3">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${timelineDot[entry.type]}`} aria-hidden="true" />
                  <div>
                    <p className="text-sm">{entry.message}</p>
                    <p className="text-xs text-muted">{formatDateTime(entry.at)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>

      <ConfirmDialog
        open={resolving}
        title="Resolve incident"
        description="Mark this incident as resolved. Everyone with alerts turned on gets a notification."
        confirmLabel="Resolve incident"
        tone="primary"
        loading={pending}
        onConfirm={resolve}
        onClose={() => setResolving(false)}
      >
        <TextAreaField label="Note (optional)" className="mt-4" value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} data-autofocus />
      </ConfirmDialog>
    </>
  );
}
