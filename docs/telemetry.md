# Service objectives and telemetry

Money Tour 0.6.1 adds rolling service objectives without an external metrics database or telemetry SDK. Open **Service objectives** in the dashboard. The authenticated JSON endpoint is `/monitor/api/telemetry`; Prometheus text is at `/monitor/metrics`. Both require the host's read permission or the standalone access token.

```sh
npx money-tour serve --slo-hours 24 --slo-availability 99.9 --slo-latency 99 --slo-latency-ms 1000 --trace-context
```

Availability is the fraction of retained **scheduled** checks that passed. Latency success requires a passing check at or below the latency threshold. A failed check counts against both objectives. Previews and manual runs do not change these objectives. Missing latency measurements are excluded from the latency objective. No samples produce an unknown value, never 100% availability.

For N samples and target T, the allowed failed samples are `N × (1 − T / 100)`. The remaining budget is `(allowed − failed) / allowed × 100`. Negative means exhausted. Burn rate is `failed / allowed`, calculated over the full rolling window, five minutes and one hour. These are observations, not automatic budget alerts.

Results cover retained logs only, bounded by `maxLogs` and `logRetentionDays`. They describe check samples, not time-weighted uptime. Pauses, missing probes, host downtime, restarts and discarded history can leave gaps. Use an external collector when complete long-term history is required. Set the retention window and capacity to cover your intended collection period. Prometheus exports rolling **gauges**, not lifetime counters; a restart does not invent earlier observations. Labels contain only protocol and result status, never URLs, names, IDs, recipients or credentials.

## Host integration

```js
const service = createMonitorService({
  slo: { windowHours: 24, availabilityTarget: 99.9, latencyTarget: 99, latencyMs: 1000 },
  traceContext: true,
  onCheck(activity) {
    // Forward to your existing telemetry adapter. It owns export, batching and shutdown.
    // activity.result.traceId / spanId correlate the check with the receiving service.
  },
});
const report = await service.telemetry();
const prometheusText = await service.metrics();
```

Opt-in W3C `traceparent` propagation adds generated trace/span IDs to outgoing HTTP and HTTP/2 checks, saved results and JSON audit exports. It never adds tracing headers to non-HTTP probes. The host callback receives completed checks; callback failures cannot stop monitoring. This is a correlation bridge. Money Tour does not yet create or export OpenTelemetry SDK spans, manage a collector, or send multi-window burn-rate notifications.

For standalone deployments, environment equivalents are `MONITOR_SLO_HOURS`, `MONITOR_SLO_AVAILABILITY`, `MONITOR_SLO_LATENCY`, `MONITOR_SLO_LATENCY_MS` and `MONITOR_TRACE_CONTEXT=true`.

## Prometheus authentication

```yaml
scrape_configs:
  - job_name: money-tour
    metrics_path: /monitor/metrics
    static_configs:
      - targets: ['127.0.0.1:4310']
    authorization:
      credentials_file: /run/secrets/money-tour-read-token
```

When mounted in a host application, authorize the scraper through the host's existing authentication callback with read permission. The public status page does not expose these endpoints.
