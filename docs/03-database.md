# 3. Database design

PostgreSQL 16 or newer, Sequelize 6, migrations written as plain SQL files and run with Umzug (`npm run migrate`).

## Conventions

- Primary keys are UUID, except `monitoring_results` which uses a `BIGINT` identity because it grows fastest and a smaller key keeps its indexes small.
- Database columns are `snake_case`. The Sequelize models use `underscored: true`, so the JavaScript code uses camelCase (`organizationId`). Every table has `created_at` and `updated_at`.
- Tables with a `deleted_at` column use soft delete (Sequelize `paranoid`): users, organizations, monitors.
- Status and role columns are `VARCHAR` with a `CHECK` constraint instead of a native PostgreSQL enum, because changing an enum later is painful in migrations. The allowed values also live in `config/constants.js`.
- Emails are stored in lowercase and have a unique index.
- Tokens (refresh, reset, invitation) are stored as a SHA-256 hash, never as the raw value.

## ER diagram

```mermaid
erDiagram
  users ||--o{ organization_members : "joins"
  organizations ||--o{ organization_members : "has"
  organizations ||--o{ invitations : "sends"
  users ||--o{ invitations : "invites"
  organizations ||--o{ monitors : "owns"
  monitors ||--o{ monitor_headers : "has"
  monitors ||--o{ monitoring_results : "produces"
  organizations ||--o{ monitoring_results : "owns"
  monitors ||--o{ incidents : "opens"
  organizations ||--o{ incidents : "owns"
  incidents ||--o{ monitoring_results : "groups"
  users ||--o{ refresh_tokens : "has"
  users ||--o{ password_reset_tokens : "requests"
  users ||--o{ notification_preferences : "sets"
  organizations ||--o{ notification_preferences : "scopes"
  organizations ||--o{ notification_logs : "owns"
  monitors ||--o{ notification_logs : "about"
  incidents ||--o{ notification_logs : "about"
  users ||--o{ notification_logs : "receives"
  organizations ||--o{ audit_logs : "records"
  users ||--o{ audit_logs : "performs"

  users {
    uuid id PK
    string email UK
    string password_hash
    boolean is_active
  }
  organizations {
    uuid id PK
    string name
    string slug UK
  }
  organization_members {
    uuid id PK
    uuid organization_id FK
    uuid user_id FK
    string role
  }
  invitations {
    uuid id PK
    uuid organization_id FK
    string email
    string token_hash UK
  }
  monitors {
    uuid id PK
    uuid organization_id FK
    string url
    string current_status
  }
  monitor_headers {
    uuid id PK
    uuid monitor_id FK
    string header_name
  }
  monitoring_results {
    bigint id PK
    uuid monitor_id FK
    uuid organization_id FK
    uuid incident_id FK
    boolean success
  }
  incidents {
    uuid id PK
    uuid monitor_id FK
    uuid organization_id FK
    string status
  }
  notification_preferences {
    uuid id PK
    uuid user_id FK
    uuid organization_id FK
  }
  notification_logs {
    uuid id PK
    uuid organization_id FK
    string dedupe_key UK
    string status
  }
  refresh_tokens {
    uuid id PK
    uuid user_id FK
    string token_hash UK
  }
  password_reset_tokens {
    uuid id PK
    uuid user_id FK
    string token_hash UK
  }
  audit_logs {
    uuid id PK
    uuid organization_id FK
    uuid user_id FK
    string action
  }
```

The spec lists 12 tables. A 13th, `audit_logs`, is added because the spec also requires audit logging of important actions.

## Table definitions

### users

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| name | VARCHAR(100) | not null |
| email | VARCHAR(255) | not null, unique, lowercase |
| password_hash | VARCHAR(100) | bcrypt, cost 12 |
| is_active | BOOLEAN | default true. False blocks login (decision D11) |
| last_organization_id | UUID | nullable. The frontend opens this organization after login |
| last_login_at | TIMESTAMPTZ | nullable |
| created_at, updated_at, deleted_at | TIMESTAMPTZ | soft delete |

### organizations

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| name | VARCHAR(100) | not null |
| slug | VARCHAR(60) | unique |
| is_personal | BOOLEAN | default false. The personal organization created at registration. It cannot be deleted and cannot take other members |
| description | VARCHAR(500) | nullable |
| notifications_enabled | BOOLEAN | default true. Organization-wide switch for alerts |
| failure_threshold | SMALLINT | default 3. Consecutive failures before a monitor is down |
| recovery_threshold | SMALLINT | default 2. Consecutive successes before a monitor is up again |
| retention_days | SMALLINT | default 90. Results older than this are deleted |
| created_at, updated_at, deleted_at | TIMESTAMPTZ | soft delete |

### organization_members

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| organization_id | UUID FK | to organizations, delete cascade |
| user_id | UUID FK | to users, delete cascade |
| role | VARCHAR(10) | check in (`owner`, `admin`, `member`, `viewer`) |
| created_at, updated_at | TIMESTAMPTZ | |

Unique: `(organization_id, user_id)`.

### invitations

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| organization_id | UUID FK | delete cascade |
| email | VARCHAR(255) | invited address, lowercase |
| role | VARCHAR(10) | `admin`, `member` or `viewer` (never `owner`) |
| token_hash | CHAR(64) | unique |
| invited_by | UUID FK | to users, set null on delete |
| expires_at | TIMESTAMPTZ | 7 days after creation |
| accepted_at, revoked_at | TIMESTAMPTZ | nullable |
| created_at, updated_at | TIMESTAMPTZ | |

Unique partial index: `(organization_id, email)` where `accepted_at` and `revoked_at` are null, so one pending invitation per address.

### monitors

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| organization_id | UUID FK | delete cascade |
| created_by | UUID FK | to users, set null on delete |
| name | VARCHAR(100) | not null |
| url | VARCHAR(2048) | not null, http or https only |
| method | VARCHAR(6) | check in `GET POST PUT PATCH DELETE HEAD` |
| interval_seconds | INTEGER | one of 60, 120, 300, 600, 900, 1800, 3600 (decision D6) |
| timeout_ms | INTEGER | 1000 to 30000, default 10000 |
| expected_status_codes | INTEGER[] | default `{200}`. Any listed code counts as success |
| expected_content | VARCHAR(500) | nullable. Text that must appear in the body |
| request_body | TEXT | nullable. Only for POST, PUT, PATCH, DELETE |
| is_active | BOOLEAN | false while paused |
| current_status | VARCHAR(10) | check in (`unknown`, `up`, `down`), default `unknown` |
| consecutive_failures | SMALLINT | default 0 |
| consecutive_successes | SMALLINT | default 0 |
| failure_threshold, recovery_threshold | SMALLINT | nullable. When null the organization values are used |
| last_checked_at | TIMESTAMPTZ | nullable |
| last_response_time_ms | INTEGER | nullable |
| last_status_code | SMALLINT | nullable |
| next_check_at | TIMESTAMPTZ | when the scheduler should queue the next check |
| claimed_at, claim_token, claim_expires_at | TIMESTAMPTZ, VARCHAR(64), TIMESTAMPTZ | set when the scheduler claims a monitor. If the job is lost, the monitor is claimed again after `claim_expires_at` |
| created_at, updated_at, deleted_at | TIMESTAMPTZ | soft delete |

Indexes: `(organization_id, deleted_at)`, and a partial index on `(next_check_at)` where `is_active` is true and `deleted_at` is null, which the scheduler uses.

### monitor_headers

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| monitor_id | UUID FK | delete cascade |
| header_name | VARCHAR(100) | |
| header_value_encrypted | TEXT | AES-256-GCM. Headers often hold API keys, so they are encrypted at rest |
| created_at, updated_at | TIMESTAMPTZ | |

Unique: `(monitor_id, header_name)`. The API returns header names and a masked value (`••••`) and never the real value.

### monitoring_results

| Column | Type | Notes |
| --- | --- | --- |
| id | BIGINT identity PK | |
| monitor_id | UUID FK | delete cascade |
| organization_id | UUID FK | delete cascade. Stored here so queries can filter by tenant without a join |
| incident_id | UUID FK | nullable, set null on delete. Set on results that belong to an incident |
| trigger_type | VARCHAR(10) | `scheduled` or `manual` |
| success | BOOLEAN | not null |
| status_code | SMALLINT | nullable |
| response_time_ms | INTEGER | nullable |
| is_timeout | BOOLEAN | default false |
| error_code | VARCHAR(30) | nullable: `TIMEOUT`, `DNS_ERROR`, `CONNECTION_ERROR`, `TLS_ERROR`, `STATUS_MISMATCH`, `CONTENT_MISMATCH`, `BLOCKED_DESTINATION`, `TOO_MANY_REDIRECTS`, `RESPONSE_TOO_LARGE` |
| error_message | VARCHAR(300) | nullable, safe text only (never internal IPs) |
| checked_at | TIMESTAMPTZ | not null |

Indexes: `(monitor_id, checked_at DESC)`, `(organization_id, checked_at DESC)`, and `(incident_id)` where `incident_id` is not null.

### incidents

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| organization_id | UUID FK | delete cascade |
| monitor_id | UUID FK | delete cascade |
| status | VARCHAR(15) | check in (`open`, `investigating`, `resolved`) |
| started_at | TIMESTAMPTZ | when the failure threshold was reached |
| resolved_at | TIMESTAMPTZ | nullable |
| resolution_type | VARCHAR(10) | nullable: `auto` or `manual` |
| acknowledged_at | TIMESTAMPTZ | nullable. When a team member acknowledged the incident |
| acknowledged_by | UUID FK | nullable, to users, set null on delete |
| resolved_by | UUID FK | nullable, to users, set null on delete |
| failure_reason | VARCHAR(300) | from the failing result |
| resolution_note | VARCHAR(500) | nullable |
| created_at, updated_at | TIMESTAMPTZ | |

Unique partial index on `(monitor_id)` where `status <> 'resolved'`. The database itself then guarantees at most one unresolved incident per monitor, even if two workers race.

### notification_preferences

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| user_id | UUID FK | delete cascade |
| organization_id | UUID FK | delete cascade |
| email_enabled | BOOLEAN | default true |
| on_down, on_recovery | BOOLEAN | default true |
| on_incident_created, on_incident_resolved | BOOLEAN | default true |
| created_at, updated_at | TIMESTAMPTZ | |

Unique: `(user_id, organization_id)`. A row is created when a user joins an organization.

### notification_logs

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| organization_id | UUID FK | delete cascade |
| monitor_id | UUID FK | nullable, set null on delete |
| incident_id | UUID FK | nullable, set null on delete |
| user_id | UUID FK | recipient, nullable, set null on delete |
| channel | VARCHAR(10) | `email` for now |
| event_type | VARCHAR(25) | `monitor_down`, `monitor_recovered`, `incident_created`, `incident_resolved` |
| recipient | VARCHAR(255) | |
| subject | VARCHAR(200) | |
| status | VARCHAR(10) | `pending`, `sent`, `failed` |
| attempts | SMALLINT | default 0 |
| last_error | VARCHAR(300) | nullable |
| dedupe_key | VARCHAR(150) | unique. Example: `incident_created:<incident_id>:<user_id>` |
| sent_at | TIMESTAMPTZ | nullable |
| created_at, updated_at | TIMESTAMPTZ | |

The unique `dedupe_key` stops the same alert from being sent twice, even if a job runs twice.

### refresh_tokens

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| user_id | UUID FK | delete cascade |
| token_hash | CHAR(64) | unique |
| family_id | UUID | all tokens that came from one login share it |
| expires_at | TIMESTAMPTZ | 7 days |
| revoked_at | TIMESTAMPTZ | nullable |
| replaced_by | UUID | nullable. The token issued in rotation |
| user_agent, ip | VARCHAR | nullable |
| created_at | TIMESTAMPTZ | |

### password_reset_tokens

| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| user_id | UUID FK | delete cascade |
| token_hash | CHAR(64) | unique |
| expires_at | TIMESTAMPTZ | 30 minutes |
| used_at | TIMESTAMPTZ | nullable. A token works once |
| created_at | TIMESTAMPTZ | |

### audit_logs

| Column | Type | Notes |
| --- | --- | --- |
| id | BIGINT identity PK | |
| organization_id | UUID FK | nullable, set null on delete |
| user_id | UUID FK | nullable, set null on delete |
| action | VARCHAR(50) | for example `monitor.created`, `member.role_changed`, `auth.login_failed` |
| entity_type, entity_id | VARCHAR | nullable |
| metadata | JSONB | small, never holds secrets |
| ip | VARCHAR(45) | nullable |
| created_at | TIMESTAMPTZ | |

Index: `(organization_id, created_at DESC)`.

## Delete rules

Users, organizations and monitors are soft deleted, so the cascades above only matter for a future purge job. Child rows that are history (notification logs, audit logs) keep their rows and set the link to null instead of disappearing.

## Retention and growth

`monitoring_results` is the table that grows. One monitor checked every minute makes about 43,000 rows a month.

- A daily maintenance job deletes results older than each organization's `retention_days` (default 90), in batches of 5,000 rows so it never locks the table for long.
- Analytics queries always filter by `monitor_id` or `organization_id` plus a time range, so the indexes above are used. Time series are grouped in SQL with `date_trunc` (5 minutes for 24 hours, 1 hour for 7 and 30 days, 1 day for 90 days).
- Later improvements if the table gets large: monthly partitions, and an hourly summary table.

## Migrations

One migration per table, in this order: users, organizations, organization_members, invitations, monitors, monitor_headers, incidents, monitoring_results, notification_preferences, notification_logs, refresh_tokens, password_reset_tokens, audit_logs. Each has a working `down`. The app never changes the schema on its own.

```bash
npm run migrate          # apply all pending migrations
npm run migrate:down     # revert the last migration
npm run migrate:status   # list applied and pending migrations
```

Applied migrations are recorded in the `schema_migrations` table.
