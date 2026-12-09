# Manual and custom probes

Manual monitors use this shape (the `probe` field selects manual mode):

```js
await service.create({
  name: 'API health', intervalSeconds: 60, timeoutSeconds: 10,
  expectedStatus: '2xx', headers: {Authorization: `Bearer ${apiToken}`},
  probe: {type: 'http', target: 'https://api.example.com/health',
    jsonPath: 'status', jsonEquals: '"ok"', maxLatencyMs: 1500},
});
```

Manual intervals: 10–86,400 seconds; timeout: 1–120 seconds. `maxLatencyMs: 0` disables the latency threshold. `expectedStatus` accepts a three-digit HTTP status or class such as `2xx`. `preview()` performs the actual check without saving a monitor, but records its check events. `create()` saves and immediately checks it. UI creation normally requires a preview, except heartbeat monitors which must exist before receiving a beat.

## Built-in behavior

| `probe.type` | Fields / actual check |
| --- | --- |
| `http` | HTTP/HTTPS `target`, `method`, `body`; status, `contains`, `jsonPath`/`jsonEquals`; redirects are not followed |
| `http2` | HTTP/2 stream, HTTPS ALPN or cleartext h2c; same assertions; no HTTP/1 fallback |
| `tcp` | `target` hostname/IP, `port`; connect, or `send` + expected `contains` text |
| `tls` | TLS chain/hostname validation plus `minDays` until expiry (default 14); default port 443 |
| `dns` | Resolver query for `recordType`: A, AAAA, CNAME, MX, TXT, NS, SRV, SOA, CAA, PTR; nonempty result, optional `contains` |
| `udp` | `target`, `port`, required `send` and `contains`; validates a reply from the connected peer, not merely successful send |
| `websocket` | WS/WSS handshake; optional `send` and expected `contains`; no redirect following |
| `smtp` | Initial `220` greeting, default port 25 or direct TLS 465 |
| `imap` | Initial `* OK` greeting, port 143 or direct TLS 993 |
| `pop3` | Initial `+OK` greeting, port 110 or direct TLS 995 |
| `ftp` | Initial `220` greeting, port 21; explicit port needed for implicit TLS |
| `ssh` | Initial SSH 2.0 banner, port 22 |
| `redis` | Optional username/password AUTH, then PING/PONG; port 6379 or TLS 6380 |
| `mqtt` | MQTT 3.1.1 CONNECT/CONNACK, optional username/password; port 1883 or TLS 8883; no publishing |
| `ping` | One ICMP response through the OS `ping` utility; requires host `allowPing: true` |
| `file` | Exists within allowed root, size and age; `maxAgeSeconds` defaults to 3,600; 0 disables age threshold |
| `disk` | Filesystem free-space percentage for an allowed path; `minFreePercent` defaults to 10 |
| `system` | Host CPU/memory, process RSS, uptime, event-loop delay; `maxCpuPercent` 95 / `maxMemoryPercent` 90 by default |
| `heartbeat` | Time since last valid pushed beat; `maxAgeSeconds` defaults to 300 |
| `custom` | Host-defined callback selected with `adapter`, receiving `config` and an AbortSignal |

The mail/FTP/SSH checks verify greeting/availability, **not** login, mail delivery, file transfers, STARTTLS or SFTP. UDP is a text request/reply probe, not a decoder for every binary protocol. WebSocket does not implement Socket.IO/GraphQL subscriptions. DNS uses the OS-configured DNS service through Node's resolver. HTTP JSON paths support dot-separated own properties (including numeric array indices), not the full JSONPath language. HTTP responses used for assertions are limited to 1 MiB; stream/WebSocket responses to 64 KiB. Response bodies are never returned in logs.

Manual HTTP/HTTP2 methods that can change remote state (`POST`, `PUT`, `PATCH`, `DELETE`) require `probe.allowMutation: true`. Only use periodic requests designed for that purpose. Swagger import remains limited to GET/HEAD/OPTIONS, with its existing interval/timeout validation. External `$ref` documents are not fetched. A socket connection alone cannot establish application health; choose content assertions or a custom adapter when needed.

## Host-owned network and filesystem policy

```js
const service = createMonitorService({
  allowedHosts: ['127.0.0.1', 'db.internal.example'],
  fileRoots: ['/srv/my-app/health', '/var/lib/my-app'],
  allowSystemProbes: true,
  allowPing: false,
  // Optional PEM CA certificate(s) for internal TLS trust:
  tlsCa: internalCaPem,
});
```

Native network probes reject private/reserved resolved addresses unless their exact hostname/IP is listed in `allowedHosts`. An allowed hostname grants access to its resolved addresses and requested ports; it is not a port ACL. Native socket/HTTP/WS connections pin the validated address while retaining TLS hostname verification. No dashboard switch enables internal targets. TLS verification is not disabled; supply the correct trusted CA. File/disk checks resolve real paths and require containment within a configured root; they read metadata, not contents. The service OS account still controls filesystem access. Custom callbacks run trusted host code and must implement any additional policy required by the host.

OpenAPI imports and webhook destinations retain their public HTTP(S)-only policy; the native probe allowlist does not enable internal Swagger imports or internal webhook delivery. For an internal HTTP service use a manual probe. ICMP requires Windows `ping.exe` or `/bin/ping` on POSIX, with OS permissions; no shell string is executed. It is disabled by default.

## Heartbeat for an existing job

Generate a long random secret in your host/secret manager, then create:

```js
const saved = await service.create({
  name: 'Nightly job', intervalSeconds: 60,
  probe: {type: 'heartbeat', token: heartbeatToken, maxAgeSeconds: 3600},
});
```

On successful job completion, POST to `/monitor/api/monitor/<id>/heartbeat` with header `x-monitor-heartbeat-token: <secret>`. Do not put the token in the query string. The endpoint has its own credential, independent of dashboard login. Only its SHA-256 hash is stored; the plain token is not returned. A heartbeat starts down until its first accepted beat and becomes down after expiry. Normal scheduling must run to detect expiry. Replacing the configuration with a new token rotates it and resets the last beat; update the sender at the same time.

## Custom protocols, databases and SDKs

Reuse a connection pool already owned by your application:

```js
const service = createMonitorService({
  customProbes: {
    database: {
      title: 'Primary database',
      async check(config, {signal}) {
        signal.throwIfAborted();
        const started = performance.now();
        // Host function: use driver timeout/cancellation for this AbortSignal.
        await yourDatabaseHealthQuery({signal});
        return {ok: true, metrics: {queryMs: performance.now() - started}};
      },
    },
  },
});
await service.create({name: 'Database', probe: {type: 'custom', adapter: 'database', config: {}}});
```

Use this mechanism for PostgreSQL/MySQL/MongoDB, AMQP, gRPC, SNMP, proprietary protocols or business checks with your existing driver. These are extension examples, not bundled native implementations. Adapter functions cannot be uploaded/executed from the dashboard. Configure trusted adapters on the server. Return `{ok, metrics?}`; only finite numeric metrics with safe names are retained. Raw exceptions are redacted. The executor bounds its wait and aborts the signal, but cannot forcibly stop arbitrary JavaScript; adapters must honor cancellation/driver deadlines and release their resources. Do not rely on monitor timeout to cancel a remote write.

## Webhooks

Set top-level `webhookUrl` and optional `webhookSecret`. Failure/recovery notifications fire on health transitions, not every check. Requests carry JSON, `x-swagger-monitor-event`, and when a secret is set, `x-swagger-monitor-signature: sha256=<HMAC-SHA256 of exact body>`. Verify signatures before processing. Each webhook attempt times out after five seconds. Temporary failures are retried with the same delivery ID. Delivery keeps the monitored service’s health independent. See [notification routing](notifications.md). The manual UI supports URL and signing secret. Never use display names to store credentials.
