# Money Tour

![Money Tour fishing net, coins and servers](https://alirezashon.github.io/money-tour/money-tour.webp)

[npm package](https://www.npmjs.com/package/money-tour) · [Getting started](https://alirezashon.github.io/money-tour/docs/start/) · [Operator guide](https://alirezashon.github.io/money-tour/docs/operations/) · [Documentation website](https://alirezashon.github.io/money-tour/) · [Contribute](https://alirezashon.github.io/money-tour/docs/contribute/)

Install one npm package in your existing **Node.js admin application** and manage service health from your own `/monitor` route. Manual monitors work without Swagger; OpenAPI import is also included. No separate monitoring server, database, hosted account or dashboard service is required for the built-in checks.

You own the routes, authentication, permissions, storage, network policy, scheduling and source code. Requires **Node.js 22.17+**, not a browser-only or Edge runtime. Optional ICMP uses the operating system's `ping` executable. Custom adapters use drivers supplied by your application.

The dashboard opens in English. Select Persian or Arabic in the language menu. A saved preference takes priority over the host default.

[Monitoring capabilities](https://alirezashon.github.io/money-tour/features/) · [Hosted plans and retention](https://alirezashon.github.io/money-tour/plans/) · [2027 roadmap](https://alirezashon.github.io/money-tour/roadmap/)

## Inside the dashboard

Open the audit log and choose **Export report** to download CSV or JSON for a date range, selected monitors and result statuses. The preview shows the number of matching retained events.

These are screenshots from a running instance with sample services. Open a screenshot for the full-size view.

![Shift overview with enabled monitors, response time and an active incident](https://alirezashon.github.io/money-tour/screens/overview.webp)

| Inventory and incident details | Live checks and response times |
| --- | --- |
| ![Monitor inventory](https://alirezashon.github.io/money-tour/screens/inventory.webp) | ![Live checks](https://alirezashon.github.io/money-tour/screens/live.webp) |

[Browse all seven dashboard views](https://alirezashon.github.io/money-tour/#screenshots).

## Install

Run these commands in your Node.js project.

```sh
npm install money-tour
npx money-tour serve --port 4310
```

Open the [local dashboard](http://127.0.0.1:4310/monitor/). The standalone CLI listens on loopback by default. Use your admin's verified session when embedding the dashboard.

To install from GitHub, run `npm install github:alirezashon/money-tour`. To develop from a source checkout, run `npm ci` and `npm start`.

The npm archive contains the compiled library, CLI, TypeScript declarations, dashboard assets, README and license notices. Its runtime dependencies are `ws` and `yaml`. The [source repository](https://github.com/alirezashon/money-tour) contains the source, build scripts and examples.

## Use your existing authentication

```js
import {createMonitorHandler} from 'money-tour/server';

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

`app` and `yourSessionService` are supplied by your application. No second port is opened in handler mode. `authorize` is authoritative: a standalone package token cannot bypass host authentication. The server enforces permissions and rechecks live-stream authorization on updates and at least every 15 seconds. [Integration and authentication guide](https://alirezashon.github.io/money-tour/docs/integration/).

## Included capabilities

- Manual creation and OpenAPI 3 / Swagger 2 import, JSON/YAML and Swagger UI discovery.
- HTTP/HTTPS, HTTP/2, TCP, TLS certificates, DNS, UDP, WebSocket, SMTP, IMAP, POP3, FTP, SSH, Redis, MQTT, optional ICMP, file freshness, disk space, system metrics, heartbeat and custom Node.js adapters.
- Actual checks, deadlines, response/text/JSON assertions and latency thresholds. [Exact protocol behavior and limits](https://alirezashon.github.io/money-tour/docs/probes/).
- Live SSE dashboard, dark/light, Persian/English/Arabic, RTL/LTR, floating action dock, selection and batch run/pause/resume/delete. CSS animations respect reduced-motion settings.
- Per-monitor notification policies, category-routed SMTP, incident acknowledgement, retryable failure/recovery webhooks, persistent logs, filters, pagination and JSON/CSV export. Full configuration replacement through the library/API.
- Default encrypted file storage or your own `MonitorStorage` adapter. Defaults: 2,000 events and seven days. [Storage, paths and backups](https://alirezashon.github.io/money-tour/docs/storage/).
- MIT-licensed source and build scripts. [Customization](https://alirezashon.github.io/money-tour/docs/contribute/).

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
import {createMonitorService} from 'money-tour';
const monitoring = createMonitorService({dataDir: './.private/monitor'});
const saved = await monitoring.create({
  name: 'Website health', intervalSeconds: 60, timeoutSeconds: 10,
  expectedStatus: '2xx',
  probe: {type: 'http', target: 'https://example.com'},
});
const stop = monitoring.startScheduler();
// Your app keeps Node alive. At shutdown: await stop();
```

Private targets require a host-side `allowedHosts` list. File/disk probes require `fileRoots`; system metrics and ICMP require explicit enablement. Dashboard users cannot enable these host capabilities. Custom callbacks reuse the host's existing database, queues or SDKs. [Probe examples](https://alirezashon.github.io/money-tour/docs/probes/) · [API reference](https://alirezashon.github.io/money-tour/docs/api/).

## Standalone CLI

```sh
npx money-tour serve --port 4310 --base-path /monitor --language en
npx money-tour check --probe-file ./health-monitor.json
npx money-tour check --spec https://fakerestapi.azurewebsites.net/swagger/v1/swagger.json --path /api/v1/Activities
npx money-tour --help
```

Default demo: [FakeREST API](https://fakerestapi.azurewebsites.net/index.html). Local dashboard: `http://127.0.0.1:4310/monitor/`. Binding outside loopback requires authentication. `check` exits 0 for healthy, 1 for failure. [Manual JSON example](https://github.com/alirezashon/money-tour/blob/main/examples/http-monitor.json).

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

CLI flags override environment variables. Library options are explicit; only storage directory/key have environment fallback inside the library. `.env` is not auto-loaded; use Node's `--env-file` or the host configuration loader. See [.env.example](https://github.com/alirezashon/money-tour/blob/main/.env.example).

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

## Join the project

Improvements to checks, accessibility, translations and documentation are welcome. Open an issue with a reproducible example or follow the [contribution guide](https://alirezashon.github.io/money-tour/docs/contribute/) to submit a pull request.

## Minimal install and optional features

The published package has one runtime dependency, `ws`. React and the dashboard CSS are precompiled; Tailwind and build tools are development dependencies only. Installing from npm does not run a build, download fonts, or install email/YAML dependencies.

On first actual SMTP delivery, Money Tour installs pinned `nodemailer`. JSON OpenAPI uses native JSON parsing; the first YAML document installs pinned `yaml`. Installs are serialized and isolated under `node_modules/money-tour/node_modules/.money-tour-features/`; your app manifest and lockfile are untouched. Failed installations can be retried. No install scripts are run.

The default dashboard uses system fonts. Enable the optional font with `--font vazirmatn`, `MONITOR_FONT=vazirmatn`, or `{ font: 'vazirmatn' }` on the server/handler. Only then does a font request download the pinned font package. To provision features before going offline:

```sh
npx money-tour features install email
npx money-tour features install yaml
npx money-tour features install vazirmatn
```

Set `MONITOR_AUTO_INSTALL=false` in read-only or network-restricted deployments. Preinstall the needed feature while building the deployment, or provide `nodemailer@10.6.5`, `yaml@2.9.1` or `@fontsource-variable/vazirmatn@5.3.0` in the host. npm and write access to the package-owned feature directory are required for automatic installation. An email notifier is synchronous to create and installs its transport only when sending; creating or importing it does not download anything.
