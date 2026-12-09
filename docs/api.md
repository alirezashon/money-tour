# API and library reference

All HTTP routes below are relative to `basePath` (default `/monitor`). JSON responses have `{data, error}`; failure responses contain a safe message and a non-2xx status. JSON request bodies are capped at 128,000 bytes.

| Method/path | Permission | Behavior |
| --- | --- | --- |
| `GET /api/config` | read / public status config | Capabilities, branding, permissions and base path |
| `GET /api/monitor` | read | Redacted saved monitor views |
| `POST /api/monitor` | manage | Validate, save and check a configuration |
| `POST /api/monitor/preview` | run | Execute configuration without saving monitor |
| `POST /api/monitor/:id/run` | run | Force a check, including paused monitors |
| `PATCH /api/monitor/:id` | manage | `{enabled: boolean}` or name/intervalSeconds/timeoutSeconds |
| `PUT /api/monitor/:id` | manage | Replace entire configuration, preserving ID/creation time/history; reset latest result and schedule next run |
| `DELETE /api/monitor/:id` | manage | Remove monitor; historical logs remain |
| `POST /api/actions` | run or manage | `{action: 'run'|'pause'|'resume'|'delete', ids: [...]}`; 1–100 IDs; per-ID results |
| `GET /api/monitor/live` | read | SSE snapshots; heartbeat/recheck every 15 seconds |
| `GET /api/logs` | read | Persistent filtered/paginated logs |
| `GET /api/monitor/spec?url=...` | read | Load public Swagger/OpenAPI source |
| `GET /api/monitor/status` | read unless publicStatus | Redacted public health summary |
| `GET /api/monitor/public-spec` | read unless publicStatus | Configured public demonstration contract |
| `POST /api/monitor/:id/heartbeat` | separate heartbeat token | Record beat and check; header `x-monitor-heartbeat-token` |
| `POST /api/session` | standalone token only | `{token}` creates a path-scoped login cookie |
| `GET /healthz` | host auth when configured | Process health, not an assertion that all services/storage are healthy |

Every protected permission also requires `read`. Batch checks run in groups of four and report `{results:[{id,ok}]}`; partial failure does not roll back successful operations. Settings PATCH accepts name, timing, a complete notificationPolicy override object, and acknowledgeIncident (current incident ID). An empty policy restores inherited settings. See [notification routing](notifications.md). Use PUT for target, credentials, assertions, webhook or protocol changes. PUT requires a full valid creation configuration, including credentials you want retained. Credentials are not returned by list APIs, and omitted credentials in a replacement are removed. Replacing a heartbeat requires a new supplied token and resets its last beat. PUT does not run a forced check: the scheduler picks up enabled monitors, or call `/run` explicitly.

Log query parameters: `monitorId`, `level` (info/warning/error), `event` (exact), `search`, `before` and `limit` (default 100, max 1000). Response: `{items, nextCursor}`. Pass the returned opaque cursor as URL-encoded `before` for older rows. Search examines monitor name, event and result message. Preview logs use monitor ID `preview`.

## Service methods

`createMonitorService(options)` exposes:

- `loadSpec(url)`, `preview(input)`, `create(input)`, `list()`.
- `run(id)`, `runDue()`, `setEnabled(id, boolean)`, `remove(id)`.
- `updateSettings(id, input)`, `replace(id, input)`, `batch(action, ids)`.
- `heartbeat(id, token)`, `logs(query)`, `capabilities()`.
- `asActor(subject, () => work)` to identify trusted host operations in logs.
- `startScheduler(intervalMs=5000)` returning an async stop function.
- `liveSnapshot()`, `subscribe(callback)` returning an unsubscribe function.
- `flush()` to await pending activity-log writes; `logs()` also waits and surfaces write failures.

Missing IDs return null/false from relevant service methods, and HTTP maps them to 404. Methods accept configuration input and validate it at runtime. The direct library does not authenticate callers; the server-side host calling it is trusted. Use exported TypeScript definitions for `MonitorOptions`, `MonitorConfiguration`, `MonitorView`, `MonitorStorage`, `MonitorData`, `CustomProbe`, `MonitorLog` and `LogQuery`.

`createMonitorHandler(options)` exposes `handle(req,res)`, `service`, `basePath` and `close()`. `createMonitorServer({...options,host,port})` additionally owns an HTTP listener; `app.url` includes the prefix, while `app.origin` does not. See generated declarations for the full return types.
