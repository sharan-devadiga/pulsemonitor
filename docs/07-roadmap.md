# 7. Development roadmap

## How each phase works

1. Design the phase and the database relations.
2. Write the code for that phase together with its tests.
3. Run the tests and review.
4. Commit with short, plain messages and move on.

No phase starts before the one before it passes its tests.

## Phases

| # | Phase | Main work | Done when |
| --- | --- | --- | --- |
| 1 | Requirements and architecture | These documents | Design documented |
| 2 | Database and ER diagram | The ER diagram and table definitions in these documents | Tables documented |
| 3 | Backend setup | Project, config and env validation, Docker Compose for PostgreSQL and Redis, Sequelize and the first migrations, `model/index.js`, response helper, error handler, request id, logger, health endpoints | `GET /health/ready` works, migrations run up and down |
| 4 | Authentication | Register, login, refresh with rotation, logout, forgot and reset password, change password, profile, deactivate and reactivate, auth rate limits, audit log | Auth tests pass, including token reuse and rate limits |
| 5 | Organizations and roles | Organizations, members, invitations, `orgContext`, `authorize`, org settings, organization switching | The two-organization isolation tests pass |
| 6 | Monitor APIs | Monitor CRUD, headers encryption, pause and resume, URL validation (layer 1), filters and pagination | CRUD, validation and role tests pass |
| 7 | Monitoring engine | `safeHttpClient`, scheduler, BullMQ queues, check worker, manual test check, graceful shutdown | The full SSRF test list passes, a monitor is checked on schedule end to end |
| 8 | Results and analytics | Results API, overview and performance analytics, indexes, retention job | Analytics match hand-calculated numbers on test data |
| 9 | Incidents | Incident rules, thresholds, auto resolve, manual status change, incident APIs | No duplicate incidents under concurrent results |
| 10 | Notifications | Email channel, templates, preferences, logs, retries, de-duplication | A failed SMTP send is retried and never sent twice |
| 11 | Frontend setup and auth | Vite, Tailwind, router, store, axios with refresh, layouts, auth pages, theme | You can register, log in, refresh and log out in the browser |
| 12 | Dashboard and monitor UI | Dashboard, monitor list, create and edit forms, details page, organization switcher | You can manage monitors from the UI |
| 13 | Analytics and incident UI | Charts, period selector, incident list and details, team members, settings pages | All 15 pages work and are responsive |
| 14 | Integration and security testing | Full test run, frontend form tests, security review, load test of the scheduler | All tests green, security checklist signed off |
| 15 | Deployment and documentation | Nginx, PM2, HTTPS, deployment guide, backup and recovery notes, Swagger, final README with real screenshots | The app runs on a VPS and the README matches reality |

## Repository plan

- Repo name suggestion: `pulsemonitor`. Layout: `backend/`, `frontend/`, `docs/`, `docker-compose.yml`, `README.md`, `LICENSE`.
- Same GitHub setup as your other repos: public, `main` protected against deletion and force pushes, topics, a description.
- Commits are short and plain, one per file or one per small change, for example `Add monitor model` or `Fix refresh token rotation`.
- No `.env` file is ever committed. Only `.env.example`.
- The README only claims what exists: no fake screenshots, no fake test results.

## What is not included in the first version

Multi-region checks, status pages, Slack and webhook alerts, billing, SSO, and two-factor authentication. The design leaves room for them, and they are listed as future improvements in the final README.
