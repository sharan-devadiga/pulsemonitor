# PulseMonitor design docs

PulseMonitor is a multi-tenant API monitoring and uptime analytics platform. Users register API endpoints, the system checks them on a schedule, records response times, opens incidents when an API fails, and sends email alerts.

These documents describe the design of the application as it is built: architecture, database, API, monitoring engine, security and roadmap. The root README has the setup and deployment steps.

| File | What it covers |
| --- | --- |
| [01-architecture.md](01-architecture.md) | System architecture, workflow, multi-tenancy, roles, frontend architecture |
| [02-backend-structure.md](02-backend-structure.md) | Backend folder structure (same style as the ecommerce API) and coding rules |
| [03-database.md](03-database.md) | ER diagram, all tables, indexes, retention |
| [04-api.md](04-api.md) | API conventions and every endpoint |
| [05-monitoring-engine.md](05-monitoring-engine.md) | Scheduler, queues, workers, incidents, notifications |
| [06-security.md](06-security.md) | Security design, SSRF protection in detail |
| [07-roadmap.md](07-roadmap.md) | The 15 phases, what is done in each and how it is tested |

## Technology and versions

Versions as declared in the `package.json` files. `package-lock.json` pins the exact versions.

Runtime: Node.js 22 LTS or newer (Vite needs 20.19+ or 22.12+). PostgreSQL 16 or newer. Redis 7 or newer, with `maxmemory-policy noeviction` because BullMQ needs it.

| Backend package | Version | Used for |
| --- | --- | --- |
| express | 5.3.0 | HTTP server |
| sequelize, pg, pg-hstore | 6.37.8, 8.23.1, 2.3.4 | ORM and PostgreSQL driver |
| umzug | 3.8.3 | Running the SQL migrations |
| bullmq | 6.7.15 | Background jobs |
| ioredis | 6.2.0 | Redis client (rate limit store) |
| jsonwebtoken, bcrypt | 9.0.3, 6.0.0 | Access tokens, password hashing |
| zod | 4.6.7 | Request validation |
| helmet, cors, cookie-parser | 9.0.0, 2.8.6, 1.4.7 | Security headers, CORS, cookies |
| express-rate-limit, rate-limit-redis | 8.7.6, 6.0.2 | Rate limiting |
| nodemailer | 10.6.7 | Email |
| undici | 8.14.1 | Outbound HTTP client for the checks |
| ipaddr.js | 2.5.0 | IP range checks for SSRF protection |
| pino, pino-http | 10.4.0, 11.0.0 | Structured logging |
| swagger-ui-express | 5.0.1 | API documentation |
| dotenv | 18.0.10 | Environment variables |
| vitest, supertest | 5.1.2, 7.3.2 | Tests |

| Frontend package | Version |
| --- | --- |
| react, react-dom | 19.3.1 |
| vite | 8.4.4 |
| tailwindcss | 4.3.5 |
| @reduxjs/toolkit, react-redux | 2.16.0, 9.3.1 |
| react-router-dom | 7.18.7 |
| axios | 1.22.0 |
| recharts | 3.11.3 |
| lucide-react | 1.93.0 |
| react-hook-form, @hookform/resolvers | 7.93.0, 7.0.21 |

## Design decisions

These choices were made during design and are implemented as described.

| # | Decision | Why |
| --- | --- | --- |
| D1 | The current organization is sent in an `X-Organization-Id` header, not stored in the JWT | A user can switch organizations without logging in again, and the server checks membership on every request |
| D2 | Routes use REST verbs (`POST /monitors`) instead of `/add`, `/edit`, `/delete` | The spec asks for REST conventions. The response body shape from the ecommerce API is kept, and `responseCode` now equals the HTTP status |
| D3 | Zod for validation | Smaller than Joi, good error messages, also usable in the frontend |
| D4 | Add a `services/` layer to the ecommerce structure | The API and the background worker both need the same check and incident logic |
| D5 | Sequelize migrations only, no `sync()` | The spec requires it. It also fixes the weak point of the ecommerce API |
| D6 | Check intervals: 1, 2, 5, 10, 15, 30 or 60 minutes | A fixed list keeps the load predictable. 1 minute is the minimum |
| D7 | Response time is measured until the response headers arrive. The body is only read when an expected-content check is set (max 256 KB) | Large bodies should not distort response times |
| D8 | Only ports 80, 443, 8080 and 8443 are allowed, configurable | Smaller SSRF surface |
| D9 | One email per state change (down plus incident created is one email, recovered plus resolved is one email) | Avoids two emails for the same moment |
| D10 | A manual test check is saved but does not change the monitor status or open incidents | A test should never trigger real alerts |
| D11 | A user can deactivate their own account, and reactivate it with email and password | The spec asks for activation and deactivation but has no platform admin role |
| D12 | MIT license | Simple and permissive |
| D13 | One repository with `backend/`, `frontend/`, `docs/`, `deploy/` and `docker-compose.yml` | One place to look |
