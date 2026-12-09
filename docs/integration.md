# Mounting, authentication and deployment

## Existing Node HTTP server

```js
import {createServer} from 'node:http';
import {createMonitorHandler} from 'money-tour/server';
const monitor = createMonitorHandler({
  basePath: '/monit', dataDir: '/var/lib/my-admin/monitor',
  authorize: async req => {
    const session = await verifyYourExistingSession(req);
    if (!session?.monitoringAccess) return null;
    return {subject: session.userId, permissions: ['read', 'run', 'manage']};
  },
  publicStatus: false,
  branding: {name: 'Operations', tagline: 'Service health'},
});
const server = createServer(async (req, res) => {
  if (await monitor.handle(req, res)) return;
  existingRequestHandler(req, res);
});
server.listen(3000);
// On shutdown: await monitor.close(), then shut down your server.
```

The session verifier and existing handler are host functions. Instantiate once per process, not per request. Outside its prefix the handler returns `false` before changing headers, consuming the body or rewriting `req.url`. `close()` stops its scheduler/SSE, flushes logs and leaves the host server alone.

For Express, use the root-mounted middleware in the README after session middleware, before `express.json()` and catch-all routes. Do not mount on `/monitor` if the framework removes that prefix from `req.url`. Fetch/Edge frameworks need a Node `IncomingMessage`/`ServerResponse` adapter; this is not a Next.js route-handler export or Edge package.

## Authorization contract

Return `{subject, permissions}` or `null` from `authorize(req)`. Verify real host sessions/tokens on the server. Never trust client-supplied role/user headers.

| Permissions | Behavior |
| --- | --- |
| `['read']` | Dashboard, list, status, logs, exports and live feed |
| `['read','run']` | Also preview and execute checks |
| `['read','run','manage']` | Also create/edit/replace/pause/resume/delete |

Permissions apply to **all monitors in that handler's store**. No per-monitor ACL or tenant isolation is implied. Separate tenants need separate service/handler instances and storage namespaces, with authenticated routing to the correct instance. Authorization exceptions fail closed. SSE rechecks on every snapshot and at least every 15 seconds. Audit logs record `subject` capped at 120 characters.

`onUnauthorized(req,res)` can integrate your login page and must finish the response. Return JSON 401 for API requests and redirect HTML requests to a fixed host login route. Do not use an unvalidated return URL. By default unauthorized requests receive JSON 401.

With `authorize`, the standalone token/session endpoint cannot bypass host authentication. `publicStatus` defaults to `false`. Opting into `true` exposes the status page, status/spec APIs and assets/config needed to render them. Names, health and the selected Swagger documentation become public; logs and management APIs remain protected.

`allowUnauthenticated: true` grants full permissions to requests reaching the handler. Use it only if the host guards every package route upstream or for explicit local use. Prefer `authorize` for role separation and actor logs.

## Standalone sessions and request protection

Standalone loopback use may be unauthenticated. Non-loopback binding or `publicOrigin` requires `accessToken` or `authorize`. Token login creates a signed session expiring after 12 hours and after server restart. Cookies are HttpOnly, SameSite=Strict, path-scoped and Secure for HTTPS browser origins. API clients may send `Authorization: Bearer ...`. The host owns TLS termination, login rate limits and its own session policy.

The handler checks browser Origin and cross-site Fetch Metadata. Set exact `publicOrigin` behind a proxy instead of trusting arbitrary forwarded headers. Heartbeat ingestion has a separate per-monitor token granting no dashboard access.

## Reverse proxy without taking over existing routes

Set `basePath: '/monitor'`, `publicOrigin: 'https://admin.example.com'` and authentication. Preserve the prefix:

```nginx
location = /monitor { return 308 /monitor/$is_args$args; }
location ^~ /monitor/ {
    proxy_pass http://127.0.0.1:4310;
    proxy_set_header Host 127.0.0.1:4310;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_read_timeout 60s;
}
# Keep existing /, /api and other locations unchanged.
```

No trailing slash on `proxy_pass` preserves `/monitor/`. SSE needs buffering disabled. Change proxy locations and `basePath` together for `/monit`. Never expose the data directory as static assets.

## Audit report API

A caller with read permission can post JSON to `<basePath>/api/logs/report`. Use `format: "preview"` for the count and monitor choices, or `"json"` / `"csv"` to download the matching events from one retained snapshot. Use ISO 8601 UTC timestamps with milliseconds for `from` (inclusive) and `until` (exclusive). The dashboard converts the last selected local day to the next local midnight.

```json
{"format":"preview","filter":{"monitorIds":["example-monitor"],"statuses":["up","down"],"level":"info"}}
```

Each list matches any selected value. Different filters apply together. An empty list includes all values. Available statuses are `up`, `down`, `unknown` and `none` (an event with no check result). Text and severity use the audit log filters. JSON retains the original event object. CSV includes UTC time, event code, monitor name and ID, actor, status, latency, HTTP status, message and metrics.

## Scheduling and processes

Handler/server scheduling is enabled by default. Set `scheduler: false` and call `handler.service.runDue()` from your existing scheduler if preferred. The library offers `startScheduler()`. Polling defaults to five seconds; each monitor has its own interval. Manual checks can run paused monitors; scheduled checks skip paused/not-due monitors and execute at most four at a time.

Processes sharing the default file store coordinate writes/runs with locks. Database adapters must supply equivalent cross-process locks. Containers need a persistent volume or durable adapter. Always-on checks require an always-on process; no exactly-once delivery or automatic distributed failover is claimed.
