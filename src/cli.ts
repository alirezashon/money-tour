#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { readFile } from 'node:fs/promises';
import { installFeature, type OptionalFeature } from './features.js';
import { createMonitorService, type MonitorOptions } from './index.js';
import { createMonitorServer, DEFAULT_SPEC_URL } from './server.js';

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    host: { type: 'string' }, port: { type: 'string' }, spec: { type: 'string' },
    'base-path': { type: 'string' }, 'public-origin': { type: 'string' },
    'data-dir': { type: 'string' }, path: { type: 'string' }, method: { type: 'string' },
    query: { type: 'string', multiple: true }, param: { type: 'string', multiple: true },
    expected: { type: 'string' }, timeout: { type: 'string' },
    'probe-file': { type: 'string' }, 'allow-host': { type: 'string', multiple: true },
    'file-root': { type: 'string', multiple: true }, system: { type: 'boolean' }, ping: { type: 'boolean' },
    'slo-hours': { type: 'string' }, 'slo-availability': { type: 'string' }, 'slo-latency': { type: 'string' }, 'slo-latency-ms': { type: 'string' }, 'trace-context': { type: 'boolean' }, language: { type: 'string' }, font: { type: 'string' }, 'max-logs': { type: 'string' }, 'retention-days': { type: 'string' }, 'scheduled-logs': { type: 'string' },
  } });
  if (values.version) { console.log(JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version); process.exit(0); }
  if (values.help) {
    console.log(`money-tour (alias: swagger-monitor) [serve|check|features] [options]

features install email|yaml|vazirmatn  Preinstall an optional feature for offline use.

serve  Start the multilingual dashboard (default).
check  Run one manual probe (--probe-file) or read-only OpenAPI operation.

--spec URL          OpenAPI JSON/YAML or Swagger UI URL
--host HOST         Bind address (default: 127.0.0.1)
--port PORT         Dashboard port (default: 4310)
--base-path PATH    Dashboard prefix (default: /monitor; e.g. /monit)
--public-origin URL Browser-facing origin behind a reverse proxy
--data-dir PATH     Encrypted storage directory
--path PATH         OpenAPI operation path for check
--method METHOD     GET, HEAD or OPTIONS (default: GET)
--query NAME=VALUE  Repeat for query parameters
--param NAME=VALUE  Repeat for path parameters
--expected STATUS  Expected status (default: 2xx)
--timeout SECONDS  Response timeout, 3..30 (default: 10)
--probe-file FILE  Run a manual probe configuration JSON with check
--allow-host HOST  Allow a private target host; repeat for multiple hosts
--file-root PATH   Permit file/disk checks within this root; repeatable
--system          Enable system resource probes
--ping            Enable ICMP through the system ping executable
--slo-hours N      Rolling scheduled-check window (default: 24 hours)
--slo-availability N  Availability objective percent (default: 99.9)
--slo-latency N    Latency objective percent (default: 99)
--slo-latency-ms N Latency threshold (default: 1000 ms)
--trace-context   Send W3C traceparent on HTTP checks and retain correlation IDs
--font FONT       system (default) or vazirmatn (downloaded when enabled)
--language LANG   Dashboard language: en (default), fa or ar
--max-logs COUNT   Maximum retained log entries (default: 2000)
--retention-days N Log retention in days (default: 7)
--scheduled-logs MODE  Store all scheduled events or only completed checks (all|completed; default: all)

Environment: MONITOR_SPEC_URL, MONITOR_HOST, MONITOR_PORT,
MONITOR_STORE_DIR, MONITOR_ENCRYPTION_KEY, MONITOR_ACCESS_TOKEN,
MONITOR_BASE_PATH, MONITOR_PUBLIC_ORIGIN.
Use Node --env-file for optional .env loading.`);
    process.exit(0);
  }
  const command = positionals[0] ?? 'serve';
  if (command === 'features') {
    if (positionals[1] !== 'install' || !['email', 'yaml', 'vazirmatn'].includes(positionals[2] ?? '')) throw new Error('Unknown feature.');
    await installFeature(positionals[2] as OptionalFeature);
    console.log('Optional feature installed.'); process.exit(0);
  }
  const font = values.font ?? process.env.MONITOR_FONT ?? 'system';
  if (font !== 'system' && font !== 'vazirmatn') throw new Error('Invalid font.');
  const specUrl = values.spec ?? process.env.MONITOR_SPEC_URL ?? DEFAULT_SPEC_URL;
  const scheduledCheckLogs = values['scheduled-logs'] ?? process.env.MONITOR_SCHEDULED_LOGS ?? 'all';
  if (scheduledCheckLogs !== 'all' && scheduledCheckLogs !== 'completed') throw new Error('--scheduled-logs must be all or completed.');
  const monitorOptions: MonitorOptions = {
    scheduledCheckLogs,
    traceContext: values['trace-context'] ?? process.env.MONITOR_TRACE_CONTEXT === 'true',
    slo: { windowHours: Number(values['slo-hours'] ?? process.env.MONITOR_SLO_HOURS ?? 24), availabilityTarget: Number(values['slo-availability'] ?? process.env.MONITOR_SLO_AVAILABILITY ?? 99.9), latencyTarget: Number(values['slo-latency'] ?? process.env.MONITOR_SLO_LATENCY ?? 99), latencyMs: Number(values['slo-latency-ms'] ?? process.env.MONITOR_SLO_LATENCY_MS ?? 1000) },
    dataDir: values['data-dir'],
    allowedHosts: values['allow-host'] ?? process.env.MONITOR_ALLOWED_HOSTS?.split(',').map(item=>item.trim()).filter(Boolean),
    fileRoots: values['file-root'] ?? process.env.MONITOR_FILE_ROOTS?.split(';').map(item=>item.trim()).filter(Boolean),
    allowSystemProbes: values.system ?? process.env.MONITOR_SYSTEM_PROBES === 'true',
    allowPing: values.ping ?? process.env.MONITOR_PING === 'true',
    maxLogs: Number(values['max-logs'] ?? process.env.MONITOR_MAX_LOGS ?? 2000),
    logRetentionDays: Number(values['retention-days'] ?? process.env.MONITOR_LOG_RETENTION_DAYS ?? 7),
    tlsCa: process.env.MONITOR_TLS_CA_FILE ? await readFile(process.env.MONITOR_TLS_CA_FILE,'utf8') : undefined,
  };
  if (command === 'check') {
    if(values['probe-file']) {
      const service=createMonitorService(monitorOptions);const result=await service.preview(JSON.parse(await readFile(values['probe-file'],'utf8')));
      console.log(JSON.stringify({result},null,2));process.exitCode=result.status==='up'?0:1;
    } else {
    if (!values.path) throw new Error('The check command requires --path.');
    const service = createMonitorService(monitorOptions);
    const spec = await service.loadSpec(specUrl);
    const operation = spec.operations.find(item => item.path === values.path && item.method === (values.method ?? 'GET').toUpperCase());
    if (!operation) throw new Error('The operation was not found in the document.');
    const pairs = (items: string[] = []) => Object.fromEntries(items.map(item => {
      const index = item.indexOf('=');
      if (index < 1) throw new Error('Parameters must use NAME=VALUE.');
      return [item.slice(0, index), item.slice(index + 1)];
    }));
    const result = await service.preview({
      name: 'CLI check', sourceUrl: spec.sourceUrl, serverUrl: operation.serverUrl ?? spec.servers[0]!.url,
      operation, queryParameters: pairs(values.query), pathParameters: pairs(values.param),
      expectedStatus: values.expected ?? '2xx', timeoutSeconds: Number(values.timeout ?? 10),
    });
    console.log(JSON.stringify({ operation: `${operation.method} ${operation.path}`, result }, null, 2));
    process.exitCode = result.status === 'up' ? 0 : 1;
    }
  } else if (command === 'serve') {
    const app = await createMonitorServer({
      ...monitorOptions, font,
      host: values.host ?? process.env.MONITOR_HOST,
      port: Number(values.port ?? process.env.MONITOR_PORT ?? 4310),
      basePath: values['base-path'] ?? process.env.MONITOR_BASE_PATH,
      publicOrigin: values['public-origin'] ?? process.env.MONITOR_PUBLIC_ORIGIN,
      specUrl, dataDir: values['data-dir'], accessToken: process.env.MONITOR_ACCESS_TOKEN,
      defaultLanguage: (values.language ?? process.env.MONITOR_LANGUAGE) as 'fa'|'en'|'ar'|undefined,
    });
    console.log(`Money Tour ready at ${app.url}`);
    let closing = false;
    const shutdown = async () => { if (closing) return; closing = true; await app.close(); };
    process.once('SIGINT', () => void shutdown());
    process.once('SIGTERM', () => void shutdown());
  } else throw new Error('Unknown command. Run money-tour --help.');
} catch {
  // Never echo user input, URLs, access tokens or environment values in errors.
  console.error('Money Tour failed. Check the command options, document availability and storage configuration. Run --help for usage.');
  process.exitCode = 1;
}
