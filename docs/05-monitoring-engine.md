# 5. Monitoring engine

This is the core of the product. The key rule: checks run in the worker, never inside an Express request.

## Parts

| Part | Runs in | Job |
| --- | --- | --- |
| Scheduler | `scheduler.js` | Finds due monitors in PostgreSQL and queues one job for each |
| Queue `monitor-checks` | Redis (BullMQ) | Holds check jobs |
| Check worker | `worker.js` | Runs the check, saves the result, updates the monitor, opens or resolves incidents |
| Queue `notifications` | Redis (BullMQ) | Holds email jobs |
| Notification worker | `worker.js` | Sends emails with retries |
| Queue `maintenance` | Redis (BullMQ) | Repeating jobs: delete old results, delete expired tokens |

PostgreSQL is the source of truth. Redis only carries jobs, so if Redis is wiped nothing is lost: the scheduler finds the due monitors again from the database.

## Flow

```mermaid
sequenceDiagram
  participant S as Scheduler
  participant DB as PostgreSQL
  participant Q as BullMQ queue
  participant W as Check worker
  participant T as Target API
  participant N as Notification worker

  loop every 5 seconds
    S->>DB: select due monitors, lock rows (SKIP LOCKED)
    S->>DB: set next_check_at = now + interval
    S->>Q: add job (unique jobId per monitor and due time)
  end
  Q->>W: next job
  W->>DB: load monitor and headers
  W->>T: request through the SSRF-safe client
  T-->>W: response, error or timeout
  W->>DB: save result, update monitor, open or resolve incident (one transaction)
  W->>Q: queue notification jobs (only after the commit)
  Q->>N: email job
  N->>DB: mark log sent or failed
```

## Scheduler

Every 5 seconds, in one transaction:

```sql
SELECT id FROM monitors
WHERE is_active AND deleted_at IS NULL AND next_check_at <= now()
ORDER BY next_check_at
LIMIT 200
FOR UPDATE SKIP LOCKED;
```

Then for those rows: set `next_check_at = now() + interval` (plus up to 10% random jitter to spread the load), commit, and add the jobs to the queue.

- `SKIP LOCKED` lets two schedulers run at once without picking the same monitor.
- A monitor that is late after downtime gets one check, not a backlog, because the next time is calculated from now.
- New monitors and resumed monitors get `next_check_at = now()` so the first check runs immediately.

## Check job

The job payload is only `{ monitorId, trigger }`. The worker always loads fresh data from the database, so a monitor that was edited, paused or deleted since queueing is handled correctly.

1. Load the monitor. If it is missing, deleted, or paused (for scheduled checks), finish without a request.
2. Build the request: method, URL, decrypted headers, body.
3. Send it with `safeHttpClient` (see [06-security.md](06-security.md)).
4. Decide success: the status code is in `expected_status_codes`, and if `expected_content` is set the body contains it.
5. Save one `monitoring_results` row.
6. For scheduled checks, update the monitor and the incident in one transaction (next section).

A failing API is a normal result, not a failed job. A job only fails for internal problems (database or Redis down), and those are retried 3 times with exponential backoff starting at 5 seconds.

## Status and incident rules

The worker locks the monitor row (`SELECT ... FOR UPDATE`) before changing its counters, so two results for the same monitor can never be processed at the same time.

```mermaid
stateDiagram-v2
  [*] --> unknown
  unknown --> up: first check succeeds
  unknown --> down: failures reach the threshold
  up --> down: failures reach the threshold
  down --> up: successes reach the recovery threshold
```

| Event | What happens |
| --- | --- |
| A check fails | `consecutive_failures + 1`, `consecutive_successes = 0` |
| A check succeeds | `consecutive_successes + 1`, `consecutive_failures = 0` |
| Failures reach `failure_threshold` (default 3) and the monitor is not down | Monitor becomes `down`, an incident is opened with the failure reason, and an alert is queued |
| Successes reach `recovery_threshold` (default 2) and the monitor is down | Monitor becomes `up`, the open incident is resolved with type `auto`, and a recovery alert is queued |
| Failures are above 0 but below the threshold | The next check is brought forward to `min(interval, 30 seconds)` to confirm quickly |

Rules that prevent false alerts and duplicates:

- One failed check never opens an incident. The threshold avoids alerts for a single network glitch.
- Failed checks after the incident is open do not create more incidents or emails.
- A person can mark an incident `investigating` or `resolved` by hand. If they resolve it while the API is still failing, no new incident is created until the monitor has been `up` once and fails again.
- The database allows only one unresolved incident per monitor (unique partial index), as a last safety net.

Manual test checks (`trigger = manual`) are saved but never change counters, status or incidents (decision D10).

## Duplicate job prevention

Three layers:

1. The scheduler locks rows with `FOR UPDATE SKIP LOCKED` and moves `next_check_at` forward in the same transaction.
2. The BullMQ `jobId` is `check-<monitorId>-<due time>`. Adding the same id twice does nothing. (BullMQ does not allow `:` in custom job ids.)
3. A worker skips a scheduled check if the monitor was already checked less than 10 seconds ago.

## Notifications

1. When the worker changes state, it inserts one `notification_logs` row per recipient with `status = pending` inside the same transaction. The row has a unique `dedupe_key`.
2. After the commit it queues a job for each row. If the process dies in between, a maintenance job re-queues `pending` rows older than 2 minutes.
3. The notification worker checks the organization switch and the user's preferences, renders the template and sends through the email channel. It retries up to 5 times with exponential backoff starting at 30 seconds, then marks the row `failed` with `last_error`.
4. One email per state change (decision D9): "down and incident opened" is one email, "recovered and incident resolved" is one email.
5. Recipients are members with `email_enabled` and the matching event switched on. Viewers can receive alerts.

New channels later (Slack, webhook) are new files in `notifications/channels/` that follow the same `send(log)` shape.

## Concurrency, shutdown and recovery

| Topic | Design |
| --- | --- |
| Concurrency | Check worker runs 20 jobs at once by default, set by `CHECK_CONCURRENCY` |
| Job lock | Lock time is 60 seconds, longer than the maximum 30 second timeout |
| Shutdown | On `SIGTERM` the scheduler stops its loop and each worker calls `worker.close()`, which waits for running jobs. PM2 `kill_timeout` is 45 seconds |
| Worker crash | BullMQ marks the job stalled and another worker picks it up |
| API restart | Nothing is lost, the API only reads and writes data |
| Redis restart | The scheduler queues due monitors again from PostgreSQL |
| PostgreSQL down | Jobs fail and are retried with backoff. `/health/ready` reports it |
| SMTP down | Email jobs are retried, the monitoring itself is not affected |

## Job logs

Every job writes structured pino logs with `jobId`, `monitorId`, `organizationId`, duration and outcome. Each check also leaves its result row, which is the permanent record. Header values and bodies are never logged.

## Retention

A daily `maintenance` job at 03:00 deletes `monitoring_results` older than the organization's `retention_days` in batches of 5,000, and removes expired invitations, reset tokens and revoked refresh tokens older than 30 days.
