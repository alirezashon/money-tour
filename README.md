# Swagger Monitor

Install one npm package in your existing **Node.js admin application** and manage service health from your own `/monitor` route. Manual monitors work without Swagger; OpenAPI import is also included. No separate monitoring server, database, hosted account or dashboard service is required for the built-in checks.

You own the routes, authentication, permissions, storage, network policy, scheduling and source code. Requires **Node.js 22.17+**, not a browser-only or Edge runtime. Optional ICMP uses the operating system's `ping` executable. Custom adapters use drivers supplied by your application.

## Install

The source is public on [GitHub](https://github.com/feshkalialiakbar-spec/swagger-monitor). Install version **0.4.1** directly from the repository (no npm registry publication required):

```sh
npm install github:feshkalialiakbar-spec/swagger-monitor#v0.4.1
```

The Git dependency is pinned to a release tag and the exact commit is recorded in the consumer lockfile. npm prepares/builds the dashboard during Git installation. Keep lifecycle scripts enabled for a source-only Git checkout. The final installed package requires only its runtime dependencies. You can also build and install a local archive:

```sh
# From the package source
npm ci
npm run build
npm pack

# From your admin application, using the actual archive path
npm install /path/to/hakbarezoghli-swagger-monitor-0.4.1.tgz
```

The archive includes the built dashboard, library, TypeScript declarations, source, build script, documentation and MIT license. Runtime dependencies are `ws` and `yaml`; React, icons, styles and local fonts are bundled. The host does not need to install React or a CSS framework.

## Use your existing authentication

```js
import {createMonitorHandler} from '@hakbarezoghli/swagger-monitor/server';

const monitor = createMonitorHandler({
  basePath: '/monitor', // '/monit' and '/tools/monitor' also work
  dataDir: './.private/monitor',
  publicStatus: false,
  defaultLanguage: 'en', // 'fa' | 'en' | 'ar'
  authorize: async req => {
    // Your existing server-side session verification.
    const user = await yourSessionService.getVerifiedUser(req);
    if (!user?.canViewMonitoring) return null;
    return {
      subject: String(user.id),
      permissions: user.canManageMonitoring
        ? ['read', 'run', 'manage'] : ['read'],
    };
  },
});

// On your existing Express app, AFTER sessions, BEFORE body parsers/catch-all.
// Mount at the root; the handler recognizes its own prefix.
app.use((req, res, next) => {
  monitor.handle(req, res).then(handled => {
    if (!handled) next();
  }).catch(next);
});
// app.use(express.json()); existing routes follow ...
// During shutdown: await monitor.close();
```

`app` and `yourSessionService` are supplied by your application. No second port is opened in handler mode. `authorize` is authoritative: a standalone package token cannot bypass host authentication. The server enforces permissions and rechecks live-stream authorization on updates and at least every 15 seconds. [Integration and authentication guide](docs/integration.md).

## Included capabilities

- Manual creation and OpenAPI 3 / Swagger 2 import, JSON/YAML and Swagger UI discovery.
- HTTP/HTTPS, HTTP/2, TCP, TLS certificates, DNS, UDP, WebSocket, SMTP, IMAP, POP3, FTP, SSH, Redis, MQTT, optional ICMP, file freshness, disk space, system metrics, heartbeat and custom Node.js adapters.
- Actual checks, deadlines, response/text/JSON assertions and latency thresholds. [Exact protocol behavior and limits](docs/probes.md).
- Live SSE dashboard, dark/light, Persian/English/Arabic, RTL/LTR, floating action dock, selection and batch run/pause/resume/delete. CSS animations respect reduced-motion settings.
- Name/timing editing, failure/recovery webhooks, persistent logs, filters, pagination and JSON/CSV export. Full configuration replacement through the library/API.
- Default encrypted file storage or your own `MonitorStorage` adapter. Defaults: 2,000 events and seven days. [Storage, paths and backups](docs/storage.md).
- MIT-licensed source and build scripts. [Customization](CONTRIBUTING.md).

## Routes remain inside your chosen prefix

| Feature | Default | Alternative |
| --- | --- | --- |
| Dashboard | `/monitor/` | `/monit/` |
| Logs | `/monitor/logs` | `/monit/logs` |
| Status | `/monitor/status` | `/monit/status` |
| API | `/monitor/api/monitor` | `/monit/api/monitor` |
| SSE | `/monitor/api/monitor/live` | `/monit/api/monitor/live` |
| Health | `/monitor/healthz` | `/monit/healthz` |

Assets, fonts, cookies, language/theme preferences and API calls use this prefix. `/monitor` redirects to `/monitor/`. Host routes `/`, `/api`, `/status` and `/monitoring` stay untouched. Standalone mode returns 404 outside the prefix. Use `basePath: '/'` only for a dedicated dashboard root. No rebuild is needed to change paths. Monitored target URLs are never rewritten.

## Library without a dashboard

```js
import {createMonitorService} from '@hakbarezoghli/swagger-monitor';
const monitoring = createMonitorService({dataDir: './.private/monitor'});
const saved = await monitoring.create({
  name: 'Website health', intervalSeconds: 60, timeoutSeconds: 10,
  expectedStatus: '2xx',
  probe: {type: 'http', target: 'https://example.com'},
});
const stop = monitoring.startScheduler();
// Your app keeps Node alive. At shutdown: await stop();
```

Private targets require a host-side `allowedHosts` list. File/disk probes require `fileRoots`; system metrics and ICMP require explicit enablement. Dashboard users cannot enable these host capabilities. Custom callbacks reuse the host's existing database, queues or SDKs. [Probe examples](docs/probes.md) · [API reference](docs/api.md).

## Standalone CLI

```sh
npx swagger-monitor serve --port 4310 --base-path /monitor --language fa
npx swagger-monitor check --probe-file ./health-monitor.json
npx swagger-monitor check --spec https://fakerestapi.azurewebsites.net/swagger/v1/swagger.json --path /api/v1/Activities
npx swagger-monitor --help
```

Default demo: [FakeREST API](https://fakerestapi.azurewebsites.net/index.html). Local dashboard: `http://127.0.0.1:4310/monitor/`. Binding outside loopback requires authentication. `check` exits 0 for healthy, 1 for failure. [Manual JSON example](examples/http-monitor.json).

| CLI environment variable | Meaning / default |
| --- | --- |
| `MONITOR_PORT`, `MONITOR_HOST` | `4310`, `127.0.0.1` |
| `MONITOR_BASE_PATH` | `/monitor` |
| `MONITOR_PUBLIC_ORIGIN` | Browser origin behind a proxy, e.g. `https://admin.example.com` |
| `MONITOR_ACCESS_TOKEN` | Standalone login token |
| `MONITOR_SPEC_URL` | Initial Swagger source, FakeREST by default |
| `MONITOR_LANGUAGE` | `fa`, `en` or `ar` |
| `MONITOR_STORE_DIR` | Data directory; otherwise `.swagger-monitor` in OS user's home |
| `MONITOR_ENCRYPTION_KEY` | Optional encryption secret instead of generated `storage.key` |
| `MONITOR_ALLOWED_HOSTS` | Comma-separated exact hosts/IPs allowed to reach private targets |
| `MONITOR_FILE_ROOTS` | Semicolon-separated allowed filesystem roots |
| `MONITOR_SYSTEM_PROBES`, `MONITOR_PING` | Set `true` to opt in |
| `MONITOR_MAX_LOGS`, `MONITOR_LOG_RETENTION_DAYS` | `2000`, `7` |
| `MONITOR_TLS_CA_FILE` | Optional PEM CA file for internal TLS |

CLI flags override environment variables. Library options are explicit; only storage directory/key have environment fallback inside the library. `.env` is not auto-loaded; use Node's `--env-file` or the host configuration loader. See [.env.example](.env.example).

## Verify the source

```sh
npm ci
npm run typecheck
npm run build
npm test
npm run test:online
npm run test:live
npm run test:package
```

Tests cover actual local protocol servers, TLS, deadlines, roles, route isolation, encrypted persistence, shared storage locking, redaction, heartbeat and installed-package imports. Online tests depend on FakeREST/httpbin availability. Reports under `output/` are excluded from the archive.

Version 0.3 data and keys remain usable. Logs added in 0.4 persist across restarts; the live feed keeps 60 events in memory. Scheduling requires a running Node process or the host scheduler calling `runDue()`; a suspended serverless function cannot perform background checks.
