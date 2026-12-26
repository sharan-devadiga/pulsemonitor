# 6. Security design

PulseMonitor makes HTTP requests to addresses that users choose. That is the biggest risk in the whole product, so it gets the most careful design.

## SSRF protection

SSRF (server-side request forgery) means a user tricks the server into requesting something it should not, such as `http://169.254.169.254/` (cloud credentials), `http://localhost:5432` or an internal admin panel.

There are two layers. The first gives users quick feedback. The second is the one that is trusted.

### Layer 1: when a monitor is saved (feedback only)

`helper/urlGuard.js` rejects the monitor if:

- The scheme is not `http` or `https` (`file:`, `gopher:`, `ftp:` and the rest are refused).
- The URL contains a username or password (`http://user:pass@host`).
- The URL is longer than 2,048 characters.
- The port is not allowed. Default allowed ports: 80, 443, 8080, 8443 (decision D8).
- The host is `localhost`, ends in `.localhost`, `.local` or `.internal`, or is `metadata.google.internal`.
- The host is an IP address in a blocked range (table below).
- The DNS lookup returns any address in a blocked range, or returns nothing.

This layer can be bypassed, because DNS can answer differently later. It only exists so that users learn about a bad URL immediately.

### Layer 2: when a check runs (the real protection)

`helper/safeHttpClient.js` is the only code that requests a monitored URL. It uses undici with a custom connection step:

1. **Resolve and check in one step.** The client resolves the hostname itself and checks every returned address against the blocked ranges. If any address is blocked, the request is refused.
2. **Connect to the address that was checked.** The socket connects to that exact IP. The hostname is not resolved a second time, so DNS rebinding (answering with a public IP first and a private IP second) does not work. The `Host` header and TLS server name still use the original hostname, so HTTPS certificates are verified normally.
3. **Redirects are handled manually.** Automatic redirects are off. At most 3 redirects are followed, and every `Location` goes through the full check again: scheme, port, hostname, DNS and IP. User headers are only sent to the original origin, never to a redirect target on another host.
4. **Limits.** Connect, header and total time limits come from `timeout_ms` (maximum 30 seconds). The body is read as a stream and stopped at 256 KB, and only when an expected-content check is set. A `Content-Length` above the limit is rejected early.
5. **No ambient settings.** Proxy environment variables are ignored, cookies are not stored, and the client does not send credentials it was not given.
6. **Safe errors.** Results store a short error code such as `BLOCKED_DESTINATION`, `DNS_ERROR` or `TIMEOUT`. The IP address that was blocked and any internal detail are never saved or returned.

### Blocked address ranges

| Range | What it is |
| --- | --- |
| `0.0.0.0/8` | "This network" and `0.0.0.0` |
| `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` | Private networks |
| `100.64.0.0/10` | Carrier-grade NAT |
| `127.0.0.0/8` | Loopback |
| `169.254.0.0/16` | Link-local, includes the cloud metadata address `169.254.169.254` |
| `192.0.0.0/24`, `192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24` | Reserved and documentation |
| `198.18.0.0/15` | Benchmark testing |
| `224.0.0.0/4`, `240.0.0.0/4`, `255.255.255.255` | Multicast, reserved, broadcast |
| `::`, `::1` | IPv6 unspecified and loopback |
| `fc00::/7` | IPv6 private (includes the AWS IPv6 metadata address `fd00:ec2::254`) |
| `fe80::/10` | IPv6 link-local |
| `ff00::/8` | IPv6 multicast |
| `2001:db8::/32` | IPv6 documentation |
| `64:ff9b::/96`, `::ffff:0:0/96` | IPv4 embedded in IPv6. The embedded IPv4 address is extracted and checked again |

The check uses `ipaddr.js`, which normalizes tricky forms such as `2130706433`, `0x7f.1` and `[::ffff:127.0.0.1]` before the range test.

### Defense in depth (deployment)

Code can have bugs, so the network also protects the server:

- The worker runs in its own Docker network or VM with an outbound firewall that drops traffic to private, link-local and metadata addresses.
- The worker runs as a non-root user, with CPU and memory limits.
- On AWS, require IMDSv2 so a leaked request cannot read credentials.
- The API server and database are not reachable from the worker's network except the database port.

### SSRF test cases

The SSRF test suite will cover at least: `file://` and `gopher://` URLs, `http://localhost`, `http://127.0.0.1`, `http://2130706433`, `http://0x7f.0.0.1`, `http://[::1]`, `http://[::ffff:127.0.0.1]`, `http://169.254.169.254`, a hostname that resolves to a private IP, a hostname that answers public first and private second (rebinding), a redirect to a private address, a redirect loop, more than 3 redirects, a URL with a username and password, a blocked port, a response bigger than the limit, and a server that never answers.

## Authentication

| Topic | Design |
| --- | --- |
| Passwords | bcrypt cost 12. 8 to 64 characters with upper case, lower case, a number and a symbol |
| Access token | JWT, 15 minutes, signed with `JWT_ACCESS_SECRET`. Contains the user id only |
| Refresh token | Random 48 bytes. Stored in the database only as a SHA-256 hash. Sent as an httpOnly, Secure, SameSite=Strict cookie limited to `/api/v1/auth`. Lives 7 days |
| Rotation | Every refresh issues a new token and revokes the old one. If a revoked token is used again, the whole token family is revoked, because it was probably stolen |
| Password reset | Random token, stored as a hash, valid 30 minutes, single use. The response is the same whether the email exists or not. Resetting a password revokes all refresh tokens |
| Login errors | One message for wrong email and wrong password, and the same for deactivated accounts |
| Brute force | Rate limits per IP and per email, stored in Redis |

## Authorization and tenant isolation

- `authenticate` checks the token, `orgContext` checks membership of the organization in the header, `authorize` checks the role.
- Roles come from `organization_members` on each request, not from the token, so removing a member takes effect immediately.
- Data from another organization answers 404, so ids cannot be guessed to learn that something exists.
- Tenant isolation tests create two organizations and try every read, update and delete route across them.

## Secrets and data

- All secrets are in environment variables. `config/env.js` stops the server at startup if one is missing or too short. `.env` is in `.gitignore`, and `.env.example` holds placeholders only.
- Monitor header values are encrypted with AES-256-GCM using `HEADER_ENCRYPTION_KEY`, and the API never returns them.
- The logger redacts `authorization`, `cookie`, `password`, `token` and header values.
- Error responses for server errors contain a generic message and a request id, never a stack trace or SQL.

## HTTP hardening

- Helmet security headers, CORS limited to `FRONTEND_URL`, JSON body limit of 100 KB.
- Rate limiting on auth routes, test checks and all other routes.
- Zod validation on every body, query and parameter. Unknown fields are removed.
- Sequelize uses parameterized queries. Raw SQL is only used for the scheduler query and analytics, with bound parameters.
- Nginx terminates HTTPS (Let's Encrypt) and sets `trust proxy` so rate limits see the real client IP.

## Audit log

Written for: login success and failure, password change and reset, organization and member changes, invitation actions, monitor create, update, delete, pause and resume, and incident status changes. Metadata never contains secrets.

## Known limits

- Monitoring from one server location means a regional network problem can look like downtime. Multi-region checks are a later improvement.
