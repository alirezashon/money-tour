import {publicTransport} from '../dist/core/public-transport.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMonitorService, parseOpenApiDocument } from '../dist/index.js';
import { createMonitorServer } from '../dist/server.js';
import { document, sourceUrl, configuration } from './helpers.mjs';

test('live service reports in-flight checks, completed results and isolated redacted activity', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'monitor-live-service-'));
  t.after(() => rm(dataDir, { recursive: true, force: true }));
  const service = createMonitorService({ dataDir });
  const isolated = createMonitorService({ dataDir: join(dataDir, 'isolated') });
  let respond = async () => new Response('{}');
  t.mock.method(publicTransport, 'fetch', (...args) => respond(...args));
  const monitor = await service.create({ ...configuration(parseOpenApiDocument(document, sourceUrl).operations[0]), headers: { Authorization: 'Bearer private-live-credential' }, webhookSecret: 'private-webhook-value' });
  let release;
  let started;
  const didStart = new Promise(resolve => { started = resolve; });
  const request = new Promise(resolve => { release = resolve; });
  respond = () => request;
  const unsubscribe = service.subscribe(started);
  const pending = service.run(monitor.id);
  await didStart;
  const running = await service.liveSnapshot();
  assert.equal(running.activeChecks.length, 1);
  assert.equal(running.activeChecks[0].monitor.id, monitor.id);
  assert.equal(running.activeChecks[0].origin, 'manual');
  assert.equal((await isolated.liveSnapshot()).activities.length, 0);
  release(new Response('{}', { status: 503 }));
  await pending;
  unsubscribe();
  const finished = await service.liveSnapshot();
  assert.equal(finished.activeChecks.length, 0);
  assert.equal(finished.activities[0].kind, 'check.completed');
  assert.equal(finished.activities[0].result.statusCode, 503);
  assert.equal(finished.monitors[0].result.status, 'down');
  assert.ok(!JSON.stringify(finished).includes('private-live-credential'));
  assert.ok(!JSON.stringify(finished).includes('private-webhook-value'));
});

test('authenticated SSE streams initial state, running checks, changes and deletions', { timeout: 10000 }, async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'monitor-live-http-'));
  const originalFetch = globalThis.fetch;
  t.mock.method(publicTransport, 'fetch', async (url, init) => {
    if (!String(url).startsWith('https://93.184.216.34')) return originalFetch(url, init);
    await new Promise(resolve => setTimeout(resolve, 150));
    return new Response('{}');
  });
  const app = await createMonitorServer({ port: 0, dataDir, scheduler: false, accessToken: 'test-stream-token' });
  const controller = new AbortController();
  t.after(async () => { controller.abort(); await app.close(); await rm(dataDir, { recursive: true, force: true }); });
  assert.equal((await fetch(app.url + '/api/monitor/live')).status, 401);
  const response = await fetch(app.url + '/api/monitor/live', { signal: controller.signal, headers: { authorization: 'Bearer test-stream-token' } });
  assert.ok(response.headers.get('content-type').includes('text/event-stream'));
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = '';
  async function nextSnapshot(predicate = () => true) {
    while (true) {
      const boundary = buffered.indexOf('\n\n');
      if (boundary >= 0) {
        const frame = buffered.slice(0, boundary); buffered = buffered.slice(boundary + 2);
        const data = frame.split('\n').find(line => line.startsWith('data: '));
        if (data) { const snapshot = JSON.parse(data.slice(6)); if (predicate(snapshot)) return snapshot; }
      } else {
        const { value, done } = await reader.read();
        assert.equal(done, false, 'Stream ended early');
        buffered += decoder.decode(value, { stream: true });
      }
    }
  }
  assert.equal((await nextSnapshot()).monitors.length, 0);
  const create = app.service.create(configuration(parseOpenApiDocument(document, sourceUrl).operations[0]));
  assert.equal((await nextSnapshot(value => value.activeChecks.length > 0)).activeChecks[0].kind, 'check.started');
  const monitor = await create;
  assert.equal((await nextSnapshot(value => value.activeChecks.length === 0 && value.monitors.length === 1)).monitors[0].result.status, 'up');
  await app.service.setEnabled(monitor.id, false);
  assert.equal((await nextSnapshot(value => value.monitors[0]?.enabled === false)).monitors[0].enabled, false);
  await app.service.remove(monitor.id);
  assert.equal((await nextSnapshot(value => value.monitors.length === 0)).monitors.length, 0);
  await reader.cancel();
});
