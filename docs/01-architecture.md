# 1. System architecture

## Overview

PulseMonitor runs as separate processes so that slow work never blocks the API:

| Process | Entry file | Job |
| --- | --- | --- |
| API server | `backend/index.js` | Handles HTTP requests from the dashboard |
| Scheduler | `backend/scheduler.js` | Every few seconds, finds monitors that are due and adds check jobs to the queue |
| Worker | `backend/worker.js` | Takes jobs from the queue: runs checks, sends emails, cleans old data |
| Frontend | `frontend/` | React dashboard, served as static files by Nginx |

The API never makes the monitoring request itself. It only reads and writes data and puts jobs in the queue.

```mermaid
flowchart LR
  user([User browser]) -->|HTTPS| nginx[Nginx]
  nginx -->|static files| fe[React dashboard]
  nginx -->|/api/v1| api[API server - Express]
  api --> pg[(PostgreSQL)]
  api --> redis[(Redis)]
  sched[Scheduler] --> pg
  sched --> redis
  redis --> worker[Worker - BullMQ]
  worker --> pg
  worker -->|safe HTTP client| target([Customer APIs])
  worker -->|SMTP| mail([Email server])
```

## Application workflow

1. A user registers, logs in and creates an organization. They become its Owner.
2. The user adds a monitor: URL, method, interval, timeout, expected status codes and optional headers, body and expected text.
3. The API validates the URL (including the SSRF rules) and saves the monitor.
4. The scheduler finds the monitor when it is due and adds a check job to the queue.
5. A worker runs the check through the SSRF-safe HTTP client and saves the result.
6. The worker updates the monitor status. After enough failures in a row it opens an incident.
7. The worker queues an email to the organization members who want alerts.
8. When the API answers correctly again, enough times in a row, the monitor recovers, the incident is resolved and a recovery email is sent.
9. The dashboard shows live status, response time charts, uptime percentages and incident history.

## Multi-tenancy

- A user can belong to many organizations through `organization_members`, with one role in each.
- Every tenant table has an `organization_id` column.
- The frontend sends the current organization in the `X-Organization-Id` header (decision D1). Switching organizations only changes that header.
- The `orgContext` middleware checks that the logged-in user is a member of that organization and sets `req.org = { id, role }`. Without a valid membership the request gets 403.
- Services never run a query on tenant data without an organization id. A small helper builds the `where` clause so it cannot be forgotten, and a test suite proves that organization A cannot read or change organization B's data.

### Roles

| Action | Owner | Admin | Member | Viewer |
| --- | :-: | :-: | :-: | :-: |
| View monitors, results, incidents, analytics | yes | yes | yes | yes |
| Create, edit, pause, resume monitors | yes | yes | yes | no |
| Delete monitors | yes | yes | no | no |
| Run a manual test check | yes | yes | yes | no |
| Change incident status | yes | yes | yes | no |
| Invite and remove members, change roles | yes | yes (not Owners) | no | no |
| Edit organization profile and settings | yes | yes | no | no |
| View notification logs | yes | yes | no | no |
| Own notification preferences | yes | yes | yes | yes |
| Delete organization, transfer ownership | yes | no | no | no |

An organization always has at least one Owner.

## Frontend architecture

```
frontend/
├── public/
├── src/
│   ├── assets/
│   ├── components/      # reusable: Button, Input, Modal, Table, Card, StatusBadge, charts
│   ├── layouts/         # AuthLayout, DashboardLayout (sidebar, top bar, org switcher)
│   ├── pages/           # one file per page
│   ├── features/        # auth, organizations, monitors, incidents, analytics, notifications
│   ├── redux/           # store.js and root setup
│   ├── services/        # axios instance and one API file per module
│   ├── hooks/           # useAuth, useOrganization, usePolling, useTheme
│   ├── routes/          # route table, ProtectedRoute, RoleRoute
│   ├── utils/
│   ├── constants/
│   ├── App.jsx
│   └── main.jsx
└── package.json
```

- **State:** Redux Toolkit slices for auth, current organization, monitors, incidents, analytics and theme. Server data is loaded with `createAsyncThunk` and the axios services.
- **Tokens:** the access token is kept in memory (Redux), never in localStorage. The refresh token is an httpOnly cookie. An axios interceptor calls `/auth/refresh` once when a request gets 401, then retries it.
- **Routing:** React Router with public routes (login, register, forgot password), protected routes, and role checks that hide buttons the user may not use. The server still enforces every permission.
- **Live data:** the dashboard and monitor list refresh every 30 seconds with a `usePolling` hook that pauses when the tab is hidden.
- **Forms:** React Hook Form with Zod resolvers.
- **Theme:** Tailwind with a `dark` class and CSS variables for the status colors: green for up, red for down, amber for investigating, grey for paused or unknown. Status is never shown by color alone, there is always a text label or an icon.
- **Charts:** Recharts line chart for response time, bar chart for failed checks, area chart for uptime.

### Pages

Login, Register, Forgot Password, Reset Password, Dashboard, Monitors List, Create Monitor, Edit Monitor, Monitor Details, Incidents, Analytics, Organization Settings, Team Members, Notification Settings, User Profile.

Dashboard widgets: total monitors, operational monitors, failing monitors, overall uptime, average response time, performance chart, recent incidents, recent monitoring activity.

Monitor list columns: name, URL, method, status, response time, last checked, interval, actions.

Every page has a loading state, an error state and an empty state with a useful next step.
