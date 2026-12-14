import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeTelemetry, prometheusMetrics } from '../dist/core/telemetry.js';
import { createMonitorService, createMemoryStorage } from '../dist/index.js';
import { createMonitorServer } from '../dist/server.js';
import { createServer } from 'node:http';

test('rolling SLOs exclude previews, manual runs, future and expired samples; budgets can be exhausted', () => {
  const now = Date.now(), monitor = { id: 'one', name: 'private target name', probeType: 'http' };
  const log = (age, status = 'up', latencyMs = 50, event = 'check.completed.scheduled') => ({ at: new Date(now - age).toISOString(), monitorId: 'one', event, result: { status, latencyMs } });
  const report = summarizeTelemetry([log(1000), log(2000, 'down'), log(3000, 'up', 2000), log(4000, 'up', null), log(1000, 'down', 10, 'check.completed.manual'), log(1000, 'down', 10, 'check.completed.preview'), log(25 * 3600000, 'down'), log(-1000, 'down')], [monitor], { availabilityTarget: 90, latencyTarget: 90 }, now);
  const item = report.monitors[0];
  assert.equal(item.availability.total, 4); assert.equal(item.availability.achievedPercent, 75);
  assert.ok(Math.abs(item.availability.remainingBudgetPercent + 150) < 0.001);
  assert.equal(item.latency.total, 3); assert.equal(item.latency.bad, 2);
  assert.ok(item.burnRate5m > 1); assert.ok(item.burnRate1h > 1);
  const text = prometheusMetrics(report);
  assert.ok(text.includes('money_tour_window_checks{protocol="http",status="down"} 1'));
  assert.ok(!text.includes(monitor.name)); assert.ok(!text.includes('NaN'));
  const empty = summarizeTelemetry([], [monitor]);
  assert.equal(empty.monitors[0].availability.achievedPercent, null);
  for (const bad of [{ availabilityTarget: 100 }, { windowHours: NaN }, { latencyMs: 0 }]) assert.throws(() => summarizeTelemetry([], [], bad));
});

test('metrics and telemetry require read access; opted-in trace IDs reach checks and audit history', async t => {
  const checked = [];
  const app = await createMonitorServer({ port: 0, accessToken: 'test-only-secret', scheduler: false, storage: createMemoryStorage(), traceContext: true,
    onCheck(activity) { checked.push(activity); throw new Error('host telemetry offline'); },
    customProbes: { sample: { title: 'sample', async check() { return { ok: true }; } } } });
  t.after(() => app.close());
  assert.equal((await fetch(app.url + '/metrics')).status, 401);
  assert.equal((await fetch(app.url + '/api/telemetry')).status, 401);
  const monitor = await app.service.create({ name: 'sample', probe: { type: 'custom', adapter: 'sample' } });
  assert.match(monitor.result.traceId, /^[a-f0-9]{32}$/);
  assert.match(monitor.result.spanId, /^[a-f0-9]{16}$/);
  assert.equal(checked.length, 1);
  const headers = { authorization: 'Bearer test-only-secret' };
  const response = await fetch(app.url + '/metrics', { headers });
  assert.equal(response.status, 200); assert.match(response.headers.get('content-type'), /text\/plain/);
  const report = await (await fetch(app.url + '/api/telemetry', { headers })).json();
  assert.equal(report.data.monitors[0].availability.total, 0);
  const logs = await app.service.logReport();
  assert.ok(logs.items.some(row => row.result?.traceId === monitor.result.traceId));
});

test('HTTP checks propagate opt-in traceparent and only scheduled runs contribute to objectives', async t => {
  const received = [];
  const target = createServer((request, response) => { received.push(request.headers.traceparent); response.end('ok'); });
  await new Promise(resolve => target.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => target.close(resolve)));
  const storage = createMemoryStorage();
  const service = createMonitorService({ storage, traceContext: true, allowedHosts: ['127.0.0.1'] });
  const monitor = await service.create({ name: 'trace test', probe: { type: 'http', target: `http://127.0.0.1:${target.address().port}/` } });
  assert.equal(received[0], `00-${monitor.result.traceId}-${monitor.result.spanId}-01`);
  assert.equal((await service.telemetry()).monitors[0].availability.total, 0);
  const data = await storage.read(); data.monitors[0].nextRunAt = new Date(0).toISOString(); await storage.write(data);
  await service.runDue();
  const objective = (await service.telemetry()).monitors[0].availability;
  assert.equal(objective.total, 1); assert.equal(objective.achievedPercent, 100);
  assert.equal(objective.remainingBudgetPercent, 100);
  const plain = createMonitorService({ storage: createMemoryStorage(), allowedHosts: ['127.0.0.1'] });
  await plain.create({ name: 'untraced', probe: { type: 'http', target: `http://127.0.0.1:${target.address().port}/` } });
  assert.equal(received.at(-1), undefined);
});
