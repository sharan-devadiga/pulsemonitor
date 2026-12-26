import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useSelector } from "react-redux";
import { Activity, Pause, Play, Plus, Search, Trash2 } from "lucide-react";
import { monitorApi } from "../../api/endpoints.js";
import { selectCurrentOrganization } from "../../app/organizationSlice.js";
import { PageHeader, Panel } from "../../components/layout.jsx";
import { tableClasses } from "../../utils/tableClasses.js";
import { EmptyState, ErrorState, PageLoader } from "../../components/feedback.jsx";
import { MonitorStatus } from "../../components/StatusBadge.jsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.jsx";
import { Pagination } from "../../components/Pagination.jsx";
import { Button } from "../../components/Button.jsx";
import { SelectField, inputClass } from "../../components/Field.jsx";
import { useRequest } from "../../utils/useRequest.js";
import { useAction } from "../../utils/useAction.js";
import { can } from "../../utils/roles.js";
import { formatInterval, timeAgo } from "../../utils/format.js";

const STATUS_FILTERS = [
  { value: "", label: "All statuses" },
  { value: "up", label: "Up" },
  { value: "down", label: "Down" },
  { value: "unknown", label: "Pending" },
];

export function MonitorsPage() {
  const organization = useSelector(selectCurrentOrganization);
  const [params, setParams] = useSearchParams();
  const page = Number(params.get("page")) || 1;
  const status = params.get("status") || "";
  const urlSearch = params.get("search") || "";
  const [search, setSearch] = useState(urlSearch);
  const [target, setTarget] = useState(null);
  const { pending, run } = useAction();

  useEffect(() => {
    const timer = setTimeout(() => {
      if (search === urlSearch) return;
      setParams((current) => {
        const next = new URLSearchParams(current);
        if (search) next.set("search", search);
        else next.delete("search");
        next.delete("page");
        return next;
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [search, urlSearch, setParams]);

  const update = (key, value) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.delete("page");
      return next;
    });

  const { data, error, loading, reload } = useRequest(
    () => monitorApi.list({ page, status, search: urlSearch, limit: 20 }),
    `${page}|${status}|${urlSearch}`,
    { intervalMs: 15000 },
  );

  const canWrite = can.writeMonitors(organization.role);
  const canDelete = can.deleteMonitors(organization.role);

  const toggle = async (monitor) => {
    const result = await run(
      () => (monitor.isPaused ? monitorApi.resume(monitor.id) : monitorApi.pause(monitor.id)),
      monitor.isPaused ? "Monitor resumed" : "Monitor paused",
    );
    if (result.ok) reload();
  };

  const remove = async () => {
    const result = await run(() => monitorApi.remove(target.id), "Monitor deleted");
    if (result.ok) {
      setTarget(null);
      reload();
    }
  };

  const filtered = Boolean(status || urlSearch);

  return (
    <>
      <PageHeader
        title="Monitors"
        description="Every endpoint this organization watches."
        actions={
          canWrite ? (
            <Link to="/monitors/new" className="inline-flex h-9 items-center gap-2 rounded-control bg-accent px-3.5 text-sm font-medium text-accent-ink hover:opacity-90">
              <Plus className="size-4" aria-hidden="true" />
              Add monitor
            </Link>
          ) : null
        }
      />

      <Panel flush>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search monitors"
              placeholder="Search by name or URL"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
          <SelectField
            aria-label="Status"
            className="sm:w-48"
            value={status}
            onChange={(event) => update("status", event.target.value)}
            options={STATUS_FILTERS}
          />
        </div>

        {loading && !data ? <PageLoader /> : null}
        {error ? <ErrorState error={error} onRetry={reload} /> : null}

        {data && data.items.length === 0 ? (
          <EmptyState
            icon={Activity}
            title={filtered ? "No monitors match your filters" : "No monitors yet"}
            description={filtered ? "Try a different search or status." : "Add a monitor to start tracking uptime and response time."}
          />
        ) : null}

        {data && data.items.length > 0 ? (
          <div className={tableClasses.wrap}>
            <table className={tableClasses.table}>
              <thead className={tableClasses.head}>
                <tr>
                  <th className={tableClasses.th}>Monitor</th>
                  <th className={tableClasses.th}>Status</th>
                  <th className={tableClasses.th}>Interval</th>
                  <th className={tableClasses.th}>Last check</th>
                  <th className={`${tableClasses.th} text-right`}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((monitor) => (
                  <tr key={monitor.id} className={tableClasses.row}>
                    <td className={tableClasses.td}>
                      <Link to={`/monitors/${monitor.id}`} className="font-medium hover:underline">
                        {monitor.name}
                      </Link>
                      <p className="max-w-xs truncate text-xs text-muted sm:max-w-md">
                        {monitor.method} {monitor.url}
                      </p>
                    </td>
                    <td className={tableClasses.td}>
                      <MonitorStatus monitor={monitor} />
                    </td>
                    <td className={`${tableClasses.td} text-muted`}>{formatInterval(monitor.intervalSeconds)}</td>
                    <td className={`${tableClasses.td} text-muted`}>{timeAgo(monitor.lastCheckedAt)}</td>
                    <td className={`${tableClasses.td} text-right`}>
                      <div className="flex justify-end gap-1">
                        {canWrite ? (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={monitor.isPaused ? `Resume ${monitor.name}` : `Pause ${monitor.name}`}
                            onClick={() => toggle(monitor)}
                            disabled={pending}
                          >
                            {monitor.isPaused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
                          </Button>
                        ) : null}
                        {canDelete ? (
                          <Button size="icon" variant="ghost" aria-label={`Delete ${monitor.name}`} onClick={() => setTarget(monitor)}>
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {data ? <Pagination pagination={data.pagination} onChange={(next) => update("page", String(next))} /> : null}
      </Panel>

      <ConfirmDialog
        open={Boolean(target)}
        title="Delete monitor"
        description={target ? `Delete ${target.name}? Its check history and incidents are removed too. This cannot be undone.` : ""}
        confirmLabel="Delete monitor"
        loading={pending}
        onConfirm={remove}
        onClose={() => setTarget(null)}
      />
    </>
  );
}
