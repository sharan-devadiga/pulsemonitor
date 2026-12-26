# 2. Backend structure

The backend follows the same layout as the ecommerce API: one folder per module, one file per action, an `apiHelper.js` in each module that wires the routes, and `model/`, `helper/`, `config/` and `middlewares/` folders. A few parts are added because this project needs them. The table at the end lists every difference and the reason.

```
backend/
├── index.js                     # API server entry
├── routes.js                    # mounts every module under /api/v1
├── worker.js                    # background worker entry (checks, emails, cleanup)
├── scheduler.js                 # finds due monitors and queues them
├── ecosystem.config.cjs         # PM2: api, worker, scheduler
├── .sequelizerc
├── .env.example
├── package.json
├── migrations/                  # one migration per table
├── tests/
└── src/
    ├── config/
    │   ├── env.js               # reads and validates environment variables at startup
    │   ├── constants.js         # roles, statuses, intervals, regex
    │   └── global.js            # RESPONSE codes (same as the HTTP status)
    ├── controllers/
    │   ├── auth/                # register, login, refresh, logout, forgotPassword,
    │   │                        # resetPassword, changePassword, myProfile, updateProfile,
    │   │                        # deactivate, reactivate, apiHelper
    │   ├── organization/        # create, list, details, update, remove, settings, apiHelper
    │   ├── member/              # list, updateRole, remove, apiHelper
    │   ├── invitation/          # invite, list, revoke, accept, apiHelper
    │   ├── monitor/             # add, list, details, edit, remove, pause, resume,
    │   │                        # testCheck, checkStatus, results, analytics, apiHelper
    │   ├── incident/            # list, details, update, apiHelper
    │   ├── analytics/           # overview, performance, apiHelper
    │   ├── notification/        # preferences, logs, apiHelper
    │   └── health/              # live, ready, apiHelper
    ├── services/                # business logic (see below)
    │   ├── authService.js
    │   ├── tokenService.js
    │   ├── organizationService.js
    │   ├── memberService.js
    │   ├── monitorService.js
    │   ├── checkService.js      # runs one check and saves the result
    │   ├── incidentService.js   # opens and resolves incidents
    │   ├── analyticsService.js
    │   ├── notificationService.js
    │   └── auditService.js
    ├── model/
    │   ├── index.js             # connects once, defines every model and association
    │   └── user.js, organization.js, organizationMember.js, invitation.js, monitor.js,
    │       monitorHeader.js, monitoringResult.js, incident.js, notificationPreference.js,
    │       notificationLog.js, refreshToken.js, passwordResetToken.js, auditLog.js
    ├── middlewares/
    │   ├── authenticate.js      # verifies the access token
    │   ├── orgContext.js        # checks membership, sets req.org
    │   ├── authorize.js         # authorize(["owner","admin"]) role check
    │   ├── validate.js          # runs a Zod schema on body, query or params
    │   ├── rateLimiter.js
    │   ├── requestId.js
    │   └── errorHandler.js      # one place for unhandled errors and 404
    ├── validators/              # Zod schemas, one file per module
    ├── helper/
    │   ├── database.js          # Sequelize connection
    │   ├── responseHelper.js    # send() and setErrResMsg(), same as the ecommerce API
    │   ├── tenant.js            # builds organization-scoped where clauses
    │   ├── safeHttpClient.js    # SSRF-safe outbound requests
    │   ├── urlGuard.js          # URL and IP validation
    │   ├── crypto.js            # token hashing, header encryption
    │   ├── mailer.js            # Nodemailer transport
    │   └── logger.js            # pino with secret redaction
    ├── queues/                  # queue definitions and shared options
    ├── workers/                 # checkWorker, notificationWorker, maintenanceWorker
    ├── jobs/                    # job payload builders and the retention cleanup
    ├── notifications/
    │   ├── channels/email.js    # the only channel for now
    │   └── templates/           # email templates
    └── utils/
```

## How a request flows

```
routes.js -> controllers/monitor/apiHelper.js -> middlewares -> controller -> service -> model
```

- **apiHelper.js** only wires verbs and middlewares to controller functions.
- **Controller** (one per file) reads the request, calls the service and sends the response with `send()`. No business logic.
- **Service** holds the rules and the database queries. The API and the worker both call services, so the logic exists once.
- **Model** defines tables and associations. Models never import services.

Example of the wiring, to show the pattern:

```js
// controllers/monitor/apiHelper.js
let router = Router();
router.get("/", authenticate, orgContext, validate(listSchema), listMonitors);
router.post("/", authenticate, orgContext, authorize(WRITERS), validate(addSchema), addMonitor);
router.get("/:id", authenticate, orgContext, getMonitor);
export default router;
```

## Response format

The same body as the ecommerce API, with real HTTP status codes:

```json
{ "responseCode": 200, "responseMessage": "Everything worked as expected", "responseData": {} }
```

List endpoints return `responseData: { items: [], pagination: { page, limit, total, totalPages } }`. `responseCode` equals the HTTP status code. The table is in [04-api.md](04-api.md).

## Rules

1. Every query on tenant data includes the organization id, built with `helper/tenant.js`.
2. Controllers never import models. They call services.
3. Nothing in `index.js` or any controller makes an outbound request to a monitored URL. Only `checkService` does, through `safeHttpClient`.
4. All input is validated with a Zod schema before the controller runs.
5. Environment variables are read only in `config/env.js`. Nothing is hardcoded.
6. Passwords, tokens and header values are never logged or returned.
7. Database changes go through migrations. `sync()` is never used.

## Differences from the ecommerce API

| Ecommerce API | PulseMonitor | Why |
| --- | --- | --- |
| Each model file has a lazy `initXModel()` function | `model/index.js` connects once at startup and defines all models | Several processes and many models need one shared set of associations |
| Tables created with `sync()` | Migrations in `migrations/` | Required for production, and safe for schema changes |
| Business logic inside controllers | Logic in `services/`, controllers stay thin | The worker needs the same check and incident logic |
| Routes like `/products/add` and custom response codes (700 for not found) | REST routes like `POST /monitors`, and `responseCode` equal to the HTTP status | The spec asks for REST conventions, and one number is easier to remember |
| Validation written by hand in each controller | Zod schemas in `validators/` plus a `validate` middleware | Less repeated code, consistent errors |
| One process | Three processes: API, worker, scheduler | Background monitoring |
| Config read from `process.env` everywhere | `config/env.js` validates once at startup | The server refuses to start with missing settings |
| Role stored in the JWT | Role read from `organization_members` on each request | A user has a different role in each organization |
| `middlewares/`, `helper/`, `config/`, `controllers/<module>/<action>.js`, `apiHelper.js`, `routes.js`, `index.js` | Kept as they are | Same structure you already know |
