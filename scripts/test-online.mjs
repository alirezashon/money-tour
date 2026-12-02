import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createMonitorServer } from '../dist/server.js';
import { createMonitorService } from '../dist/index.js';

const dataDir = await mkdtemp(join(tmpdir(), 'swagger-monitor-online-'));
const app = await createMonitorServer({ port: 0, dataDir, scheduler: false });
const checks = [];
async function api(path, body, method = 'POST') {
  const response = await fetch(app.url + path, body === undefined ? undefined : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const envelope = await response.json();
  assert.equal(envelope.error, null);
  assert.ok(response.ok);
  return envelope.data;
}
try {
  for (const entry of [
    { label: 'OpenAPI 3 / FakeREST', source: 'https://fakerestapi.azurewebsites.net/swagger/v1/swagger.json', path: '/api/v1/Activities', params: {} },
    { label: 'Swagger 2 / httpbin', source: 'https://httpbin.org/spec.json', path: '/get', params: {} },
    { label: 'Path parameters / FakeREST', source: 'https://fakerestapi.azurewebsites.net/swagger/v1/swagger.json', path: '/api/v1/Activities/{id}', params: { id: '1' } },
  ]) {
    const spec = await api(`/api/monitor/spec?url=${encodeURIComponent(entry.source)}`);
    const operation = spec.operations.find(operation => operation.method === 'GET' && operation.path === entry.path);
    assert.ok(operation, `Missing operation ${entry.path}`);
    const input = { name: entry.label, sourceUrl: spec.sourceUrl, serverUrl: spec.servers[0].url, operation, pathParameters: entry.params };
    const preview = await api('/api/monitor/preview', input);
    assert.equal(preview.result.statusCode, 200);
    assert.equal(preview.result.status, 'up');
    const monitor = await api('/api/monitor', input);
    assert.equal(monitor.result.status, 'up');
    assert.equal((await createMonitorService({ dataDir }).list()).find(item => item.id === monitor.id).result.status, 'up');
    const paused = await api(`/api/monitor/${monitor.id}`, { enabled: false }, 'PATCH');
    assert.equal(paused.enabled, false);
    const rerun = await api(`/api/monitor/${monitor.id}/run`, {});
    assert.equal(rerun.result.statusCode, 200);
    checks.push({ name: entry.label, source: entry.source, operation: `GET ${entry.path}`, statusCode: rerun.result.statusCode, status: rerun.result.status, latencyMs: rerun.result.latencyMs, operationCount: spec.operations.length });
    const removed = await fetch(`${app.url}/api/monitor/${monitor.id}`, { method: 'DELETE' });
    assert.equal(removed.status, 200);
  }
  for (const url of ['https://fakerestapi.azurewebsites.net/', 'https://httpbin.org/']) {
    const spec = await api(`/api/monitor/spec?url=${encodeURIComponent(url)}`);
    assert.ok(spec.operations.length > 0);
    checks.push({ name: 'Swagger UI URL discovery', source: url, specUrl: spec.specUrl, operationCount: spec.operations.length, status: 'passed' });
  }
  const report = { checkedAt: new Date().toISOString(), checks, lifecycle: 'preview, create, reopen encrypted storage, pause, run manually, delete' };
  await mkdir('output', { recursive: true });
  await writeFile('output/online-test-report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await app.close();
  await rm(dataDir, { recursive: true, force: true });
}
