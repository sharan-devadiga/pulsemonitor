# API Reference

Base path: `/api/v1`. All JSON uses camelCase. Timestamps are ISO 8601 in UTC.

## Envelope

Every response has the same shape. `responseCode` equals the HTTP status.

```json
{ "responseCode": 200, "responseMessage": "Everything worked as expected", "responseData": {} }
```

Validation errors return 400 with `responseData.errors = [{ field, message }]`.

| Code | Meaning |
| --- | --- |
| 200 | OK |
| 201 | Created |
| 400 | Validation failed |
| 401 | Missing, invalid or expired credentials |
| 403 | Authenticated but not allowed (role, CSRF, not a member) |
| 404 | Not found, including resources of another organization |
| 409 | Conflict (duplicate, invalid state) |
| 429 | Rate limited |
| 500 | Unexpected error |

## Headers

| Header | Used for |
| --- | --- |
| `Authorization: Bearer <accessToken>` | All routes except the public auth routes |
| `X-Organization-Id` | All organization scoped routes (monitors, incidents, analytics, notifications, members, invitations, current organization) |
| `X-CSRF-Token` | `/auth/refresh`, `/auth/logout`, `/auth/logout-all`. Must equal the `csrfToken` cookie |

Cookies set on login, register and refresh:

- `refreshToken`: httpOnly, SameSite=Strict, path `/api/v1/auth`, Secure in production
- `csrfToken`: readable by JavaScript, SameSite=Strict, path `/`

## Roles

| Action | owner | admin | member | viewer |
| --- | --- | --- | --- | --- |
| View monitors, incidents, analytics | yes | yes | yes | yes |
| Create, edit, pause, resume, test monitors | yes | yes | yes | no |
| Delete monitors | yes | yes | no | no |
| Acknowledge and resolve incidents | yes | yes | yes | no |
| Invite, remove members, change roles | yes | yes | no | no |
| Edit organization settings | yes | yes | no | no |
| View notification logs | yes | yes | no | no |
| Delete organization, transfer ownership | yes | no | no | no |

Admins cannot change or remove owners, and cannot grant the owner role.

## Auth

Public routes are rate limited.

| Method | Path | Body | Success |
| --- | --- | --- | --- |
| POST | `/auth/register` | `name, email, password` | 201 `{ user, organization, accessToken }` |
| POST | `/auth/login` | `email, password` | 200 `{ user, organizations, lastOrganizationId, accessToken }` |
| POST | `/auth/refresh` | none (cookie + CSRF) | 200 `{ accessToken }` |
| POST | `/auth/logout` | none (cookie + CSRF) | 200 `{}` |
| POST | `/auth/logout-all` | none (Bearer + CSRF) | 200 `{}` |
| POST | `/auth/forgot-password` | `email` | 200 `{}` always, even for unknown emails |
| POST | `/auth/reset-password` | `token, password` | 200 `{}` and every session is revoked |
| GET | `/auth/me` | | 200 `{ user, organizations }` |
| PATCH | `/auth/me` | `name` | 200 `{ user }` |
| POST | `/auth/change-password` | `currentPassword, newPassword` | 200 `{}` and other sessions are revoked |
| POST | `/auth/deactivate` | `password` | 200 `{}` |
| POST | `/auth/reactivate` | `email, password` | 200 `{}` |

Shapes:

```
user          { id, name, email }
organization  { id, name, slug, isPersonal, role }
```

Rules:

- Password: 8 to 64 characters with a lowercase letter, an uppercase letter, a digit and one of `@.#$!%*?&`.
- Emails are lowercased.
- Registering creates the user, a personal organization and an owner membership in one transaction.
- A refresh token is single use. Reusing a rotated token revokes the whole token family and returns 401.
- Deactivation fails with 409 while the user is the only owner of a non personal organization that has other members. Personal organizations are deleted with the account.

## Organizations

| Method | Path | Role | Body | Success |
| --- | --- | --- | --- | --- |
| GET | `/organizations` | any user | | `{ organizations: [organization] }` |
| POST | `/organizations` | any user | `name` | 201 `{ organization }` |
| POST | `/organizations/switch` | member of target | `organizationId` | `{ organization }` and saves `lastOrganizationId` |
| GET | `/organizations/current` | any member | | `{ organization: { ..., failureThreshold, recoveryThreshold, retentionDays, memberCount } }` |
| PATCH | `/organizations/current` | owner, admin | `name?, failureThreshold?, recoveryThreshold?, retentionDays?` | `{ organization }` |
| DELETE | `/organizations/current` | owner | `confirmName` | `{}`. 409 for a personal organization, 400 if the name does not match |
| POST | `/organizations/current/leave` | any member | | `{}`. 409 for the last owner |

Limits: `failureThreshold` 1 to 10, `recoveryThreshold` 1 to 10, `retentionDays` 7 to 365.

### Members

| Method | Path | Role | Body | Success |
| --- | --- | --- | --- | --- |
| GET | `/organizations/current/members` | any member | | `{ members: [{ userId, name, email, role, joinedAt }] }` |
| PATCH | `/organizations/current/members/:userId` | owner, admin | `role` | `{ member }`. Granting `owner` is owner only and makes the caller an admin |
| DELETE | `/organizations/current/members/:userId` | owner, admin | | `{}`. Cannot remove the last owner |

### Invitations

| Method | Path | Role | Body | Success |
| --- | --- | --- | --- | --- |
| GET | `/organizations/current/invitations` | owner, admin | | `{ invitations: [{ id, email, role, status, expiresAt, createdAt }] }` where status is `pending`, `accepted`, `revoked` or `expired` |
| POST | `/organizations/current/invitations` | owner, admin | `email, role` | 201 `{ invitation }`. Role is `admin`, `member` or `viewer` |
| DELETE | `/organizations/current/invitations/:id` | owner, admin | | `{}` revokes |
| POST | `/invitations/accept` | any user | `token` | `{ organization }`. The signed in email must match the invited email |

The invitation email contains `FRONTEND_URL/accept-invitation?token=<token>`. Only a SHA-256 hash of the token is stored. Tokens are valid for 7 days.

## Monitors

All routes need `X-Organization-Id`.

```
monitor {
  id, name, url, method, requestBody, intervalSeconds, timeoutMs,
  expectedStatusCodes, expectedContent, headers: [{ name }],
  isPaused, status, consecutiveFailures, lastCheckedAt, lastStatusChangeAt,
  nextCheckAt, createdAt, updatedAt
}
```

Header values are never returned. Editing headers means sending the full list again, or omitting `headers` to keep the current ones.

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/monitors` | all | Query `search, status (unknown|up|down), paused (true|false), page, limit`. Returns `{ items, pagination }` |
| POST | `/monitors` | owner, admin, member | 201 `{ monitor }` |
| GET | `/monitors/:id` | all | `{ monitor, openIncident }` |
| PATCH | `/monitors/:id` | owner, admin, member | Any create field. Changing the URL, method or headers resets status counters |
| DELETE | `/monitors/:id` | owner, admin | `{}` |
| POST | `/monitors/:id/pause` | owner, admin, member | `{ monitor }` |
| POST | `/monitors/:id/resume` | owner, admin, member | `{ monitor }`. Schedules the next check immediately |
| POST | `/monitors/test` | owner, admin, member | Runs a check from the body without saving. Rate limited |
| POST | `/monitors/:id/check` | owner, admin, member | Runs a saved check now. Stored with trigger `manual`. Does not change status or incidents |
| GET | `/monitors/:id/results` | all | Query `page, limit, from, to, success`. Returns `{ items, pagination }` |

Create and update fields:

| Field | Rule |
| --- | --- |
| `name` | 1 to 100 characters, unique per organization |
| `url` | `http` or `https`, up to 2048 characters, no credentials in the URL. Private and reserved destinations are rejected |
| `method` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`. Default `GET` |
| `requestBody` | Up to 10000 characters, only for methods that allow a body |
| `intervalSeconds` | One of 60, 120, 300, 600, 900, 1800, 3600. Default 300 |
| `timeoutMs` | 1000 to 30000. Default 10000 |
| `expectedStatusCodes` | 1 to 10 codes between 100 and 599. Default `[200]` |
| `expectedContent` | Optional text the response body must contain, up to 255 characters. Not allowed with `HEAD` |
| `headers` | Up to 20 `{ name, value }`. Names must be valid header tokens. `host`, `content-length`, `connection`, `transfer-encoding` and `cookie` are rejected |

Result shape and check response:

```
result {
  id, monitorId, incidentId, isSuccess, statusCode, responseTimeMs,
  errorCode, errorMessage, trigger, checkedAt
}
```

`POST /monitors/test` and `POST /monitors/:id/check` return `{ result }`. A blocked destination returns a normal result with `isSuccess: false` and `errorCode: "BLOCKED_DESTINATION"`.

Error codes: `TIMEOUT`, `DNS_ERROR`, `CONNECTION_ERROR`, `TLS_ERROR`, `STATUS_MISMATCH`, `CONTENT_MISMATCH`, `BLOCKED_DESTINATION`, `TOO_MANY_REDIRECTS`, `RESPONSE_TOO_LARGE`, `REQUEST_FAILED`.

## Incidents

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/incidents` | all | Query `status (open|investigating|resolved), monitorId, from, to, page, limit`. Returns `{ items, pagination }` |
| GET | `/incidents/:id` | all | `{ incident, timeline, failedResults }` |
| POST | `/incidents/:id/acknowledge` | owner, admin, member | open to investigating. 409 if already resolved |
| POST | `/incidents/:id/resolve` | owner, admin, member | Body `note?`. Resolves manually and queues a resolved notification |

```
incident {
  id, monitorId, monitorName, monitorUrl, status, title, startedAt, resolvedAt,
  durationSeconds, resolutionType, resolutionNote, lastErrorCode, failedChecks,
  acknowledgedBy: { id, name } | null, resolvedBy: { id, name } | null
}
timeline [{ type, at, message }]   type is started, acknowledged, resolved
failedResults [result]             latest 50 failed checks linked to the incident
```

A manually resolved incident whose monitor is still failing is resolved as is. The next failed run threshold opens a new incident.

## Analytics

`period` is `24h`, `7d`, `30d` or `90d`. Alternatively send `from` and `to` (ISO dates, at most 90 days apart).

| Method | Path | Role | Returns |
| --- | --- | --- | --- |
| GET | `/analytics/dashboard` | all | Organization wide summary |
| GET | `/monitors/:id/analytics` | all | Summary and series for one monitor |

```
dashboard {
  period { from, to },
  monitors { total, up, down, paused, unknown },
  openIncidents,
  checks { total, successful, failed },
  uptimePercentage,
  averageResponseTimeMs,
  recentIncidents [incident],
  slowestMonitors [{ monitorId, name, averageResponseTimeMs }]
}

monitorAnalytics {
  period { from, to },
  totalChecks, successfulChecks, failedChecks,
  uptimePercentage, averageResponseTimeMs, minResponseTimeMs, maxResponseTimeMs,
  series [{ bucket, totalChecks, successfulChecks, uptimePercentage, averageResponseTimeMs }]
}
```

Only scheduled checks count. Manual checks are excluded. Uptime is `null` when there are no checks in the range.

## Notifications

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/notifications/preferences` | all | The caller's preferences for the current organization |
| PUT | `/notifications/preferences` | all | Body `emailEnabled, onDown, onRecovery, onIncidentCreated, onIncidentResolved` |
| GET | `/notifications/logs` | owner, admin | Query `status, eventType, page, limit`. Returns `{ items, pagination }` |

```
preferences { emailEnabled, onDown, onRecovery, onIncidentCreated, onIncidentResolved }
log { id, eventType, recipient, status, attempts, lastError, monitorId, incidentId, createdAt, sentAt }
```

Rules:

- Preferences default to everything on, even when no row exists yet.
- A down email is sent when `onDown` or `onIncidentCreated` is on. A recovery email is sent when `onRecovery` or `onIncidentResolved` is on.
- Recipients are the organization members with email enabled.
- One email per recipient per state change. The `dedupeKey` is `<eventType>:<incidentId>:<userId>`.

## Health

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | Process is up |
| GET | `/health/ready` | Database and Redis reachable, 503 otherwise |
