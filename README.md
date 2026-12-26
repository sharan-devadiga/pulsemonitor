# PulseMonitor

A multi-tenant API monitoring app. You add the URLs of your APIs, PulseMonitor checks them on a schedule, records response times, opens an incident when one keeps failing, and emails your team. When the API is back, the incident closes by itself.

Built by Sharan Devadiga.

## Features

- Register, login, refresh tokens with rotation, logout, password reset, account deactivation
- Organizations with roles (owner, admin, member, viewer) and email invitations
- Monitors with method, headers, body, expected status codes, expected text, timeout and interval
- Pause and resume monitors, and a "test request" before saving
- Background checks with a scheduler and workers (BullMQ and Redis)
- Incidents with failure and recovery thresholds, acknowledge, manual resolve and a timeline
- Analytics: uptime, response time charts, status code breakdown
- Email alerts with retries and no duplicates, plus per-user preferences
- SSRF protection: private and internal addresses are blocked
- React dashboard that works on phone screens

## Tech stack

- Backend: Node.js 22, Express 5, PostgreSQL, Sequelize, Redis, BullMQ, Zod, JWT
- Frontend: React 19, Vite, Redux Toolkit, Tailwind CSS, Recharts

## Project structure

```
backend/    API, scheduler and workers
frontend/   React app
docs/       design documents
deploy/     nginx example
docker-compose.yml
```

## Run locally

You need Node.js 22, PostgreSQL 16+ and Redis 7+. Redis must use `maxmemory-policy noeviction`.

```bash
git clone https://github.com/sharan-devadiga/pulsemonitor.git
cd pulsemonitor/backend
cp .env.example .env
```

Open `.env` and set the database and Redis details. Generate the two secrets:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # JWT_ACCESS_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # HEADER_ENCRYPTION_KEY
```

Then:

```bash
npm install
npm run migrate
npm run dev
```

The API runs on `http://localhost:7000`. API docs are at `/api/docs`.

The checks need three more processes. Run each in its own terminal:

```bash
npm run scheduler
npm run worker
npm run notification-worker
```

Frontend:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

## Environment variables

All backend variables are listed in `backend/.env.example`. The important ones:

| Variable | Purpose |
| --- | --- |
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSERNAME`, `PGPASSWORD` | PostgreSQL connection |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | Redis connection |
| `JWT_ACCESS_SECRET` | Signs access tokens, at least 32 characters |
| `HEADER_ENCRYPTION_KEY` | 64 hex characters, encrypts monitor header values |
| `FRONTEND_URL` | Allowed CORS origin and the base URL used in emails |
| `MAIL_TRANSPORT`, `SMTP_*`, `MAIL_FROM` | Email sending |
| `ALLOW_PRIVATE_TARGETS` | Only for local testing. The app refuses to start with it in production |

Never commit your `.env` file.

## Migrations

```bash
npm run migrate          # apply pending migrations
npm run migrate:down     # revert the last one
npm run migrate:status   # show applied and pending
```

## Tests

Tests use a separate database and Redis. Copy `.env.example` to `.env.test` and point it to a test database.

```bash
cd backend
npm test
```

There are 265 tests. They cover auth and token rotation, role and organization isolation, SSRF blocking, the scheduler, incident rules under concurrent failures, analytics and notifications.

## Build

```bash
cd frontend
npm run build
npm run lint
```

## Deploy with Docker

```bash
cp .env.example .env     # in the project root, fill in the values
docker compose up -d --build
```

This starts PostgreSQL, Redis, runs the migrations, then starts the API, scheduler, worker, notification worker and the frontend (port from `WEB_PORT`). Put nginx or another reverse proxy with HTTPS in front. `deploy/nginx.conf` is an example. Set `COOKIE_SECURE=true` when you use HTTPS.

## Deploy with PM2

```bash
cd backend
npm ci --omit=dev
npm run migrate
pm2 start ecosystem.config.cjs
```

Build the frontend (`npm run build`) and serve `frontend/dist` with nginx. Proxy `/api` to the API.

## Limitations

- Only email alerts. No Slack or webhook alerts yet
- Checks run from one location only
- The minimum check interval is 1 minute
- Old results are deleted after the retention period (90 days by default)

## Docs

See the [docs](docs/README.md) folder for the design, database, API and security notes.

## License

MIT
