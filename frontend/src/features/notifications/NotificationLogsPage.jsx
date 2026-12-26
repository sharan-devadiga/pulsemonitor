import { useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router";
import { ScrollText } from "lucide-react";
import { notificationApi } from "../../api/endpoints.js";
import { selectCurrentOrganization } from "../../app/organizationSlice.js";
import { PageHeader, Panel } from "../../components/layout.jsx";
import { tableClasses } from "../../utils/tableClasses.js";
import { EmptyState, ErrorState, Notice, PageLoader } from "../../components/feedback.jsx";
import { NotificationStatus } from "../../components/StatusBadge.jsx";
import { Pagination } from "../../components/Pagination.jsx";
import { SelectField } from "../../components/Field.jsx";
import { useRequest } from "../../utils/useRequest.js";
import { can } from "../../utils/roles.js";
import { formatDateTime } from "../../utils/format.js";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "sent", label: "Sent" },
  { value: "failed", label: "Failed" },
];

const EVENT_OPTIONS = [
  { value: "", label: "All events" },
  { value: "monitor_down", label: "Monitor down" },
  { value: "monitor_recovered", label: "Monitor recovered" },
  { value: "incident_resolved", label: "Incident resolved" },
];

const eventLabel = Object.fromEntries(EVENT_OPTIONS.filter((item) => item.value).map((item) => [item.value, item.label]));

export function NotificationLogsPage() {
  const organization = useSelector(selectCurrentOrganization);
  const [filters, setFilters] = useState({ status: "", eventType: "", page: 1 });
  const allowed = can.viewNotificationLogs(organization.role);
  const { data, error, loading, reload } = useRequest(
    () => (allowed ? notificationApi.logs({ ...filters, limit: 20 }) : Promise.resolve(null)),
    JSON.stringify(filters),
  );

  if (!allowed) {
    return (
      <>
        <PageHeader title="Delivery log" />
        <Notice tone="warn">Only owners and admins can view the delivery log.</Notice>
      </>
    );
  }

  const change = (key, value) => setFilters((current) => ({ ...current, [key]: value, page: key === "page" ? value : 1 }));

  return (
    <>
      <PageHeader title="Delivery log" description="Every alert email this organization has queued, with its delivery status." />
      <Panel flush>
        <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-2">
          <SelectField aria-label="Status" value={filters.status} onChange={(event) => change("status", event.target.value)} options={STATUS_OPTIONS} />
          <SelectField aria-label="Event" value={filters.eventType} onChange={(event) => change("eventType", event.target.value)} options={EVENT_OPTIONS} />
        </div>

        {loading && !data ? <PageLoader /> : null}
        {error ? <ErrorState error={error} onRetry={reload} /> : null}
        {data && data.items.length === 0 ? (
          <EmptyState icon={ScrollText} title="No notifications" description="Alerts appear here when a monitor goes down or recovers." />
        ) : null}

        {data && data.items.length > 0 ? (
          <div className={tableClasses.wrap}>
            <table className={tableClasses.table}>
              <thead className={tableClasses.head}>
                <tr>
                  <th className={tableClasses.th}>Queued</th>
                  <th className={tableClasses.th}>Event</th>
                  <th className={tableClasses.th}>Recipient</th>
                  <th className={tableClasses.th}>Status</th>
                  <th className={tableClasses.th}>Attempts</th>
                  <th className={tableClasses.th}>Detail</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((log) => (
                  <tr key={log.id} className={tableClasses.row}>
                    <td className={`${tableClasses.td} whitespace-nowrap`}>{formatDateTime(log.createdAt)}</td>
                    <td className={tableClasses.td}>
                      {log.incidentId ? (
                        <Link to={`/incidents/${log.incidentId}`} className="hover:underline">
                          {eventLabel[log.eventType] || log.eventType}
                        </Link>
                      ) : (
                        eventLabel[log.eventType] || log.eventType
                      )}
                    </td>
                    <td className={tableClasses.td}>{log.recipient}</td>
                    <td className={tableClasses.td}><NotificationStatus status={log.status} /></td>
                    <td className={`${tableClasses.td} tabular-nums`}>{log.attempts}</td>
                    <td className={`${tableClasses.td} text-muted`}>{log.status === "sent" ? formatDateTime(log.sentAt) : log.lastError || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {data ? <Pagination pagination={data.pagination} onChange={(next) => change("page", next)} /> : null}
      </Panel>
    </>
  );
}
