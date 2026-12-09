import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStorage, createMonitorService } from '../dist/index.js';
import { createMonitorServer } from '../dist/server.js';

test('read-only report filters combine dates, monitors, statuses, severity and text across the full retained history', async t => {
  const storage = createMemoryStorage();
  const now = Date.now();
  const iso = n => new Date(now + n).toISOString();
  const row = (id, time, monitorId = 'alpha', status = 'up') => ({
    id: String(id), at: iso(time), level: status === 'down' ? 'error' : 'info',
    event: status === 'none' ? 'monitor.created' : 'check.completed.manual',
    monitorId, monitorName: monitorId === 'alpha' ? ' =fixture, "A"' : monitorId, actor: 'QA',
    ...(status !== 'none' && { result: { status, checkedAt: iso(time), statusCode: null, latencyMs: 2, message: 'fixture result' } }),
  });
  const batch = Array.from({ length: 1050 }, (_, i) => row(i, -7000 - i));
  await storage.write({ version: 1, monitors: [], logs: [
    ...batch, row('expired', -8 * 86400000, 'long-gone'), row('lower', -6000, 'beta', 'down'),
    row('middle', -5000, 'alpha', 'unknown'), row('no-result', -4000, 'beta', 'none'),
    row('upper', -3000, 'beta', 'down'), row('another', -5000, 'gamma', 'down'),
  ] });
  const app = await createMonitorServer({ port: 0, storage, scheduler: false,
    authorize: req => req.headers['x-test-role'] === 'reader' ? { subject: 'qa', permissions: ['read'] } : null });
  t.after(() => app.close());
  const post = (format, filter = {}, role = 'reader') => fetch(app.url + '/api/logs/report', { method: 'POST',
    headers: { 'content-type': 'application/json', 'x-test-role': role }, body: JSON.stringify({ format, filter }) });
  assert.equal((await post('json', {}, 'guest')).status, 401);
  const filters = { from: iso(-6000), until: iso(-3000), monitorIds: ['beta', 'alpha'], statuses: ['unknown', 'down'] };
  const preview = (await (await post('preview', filters)).json()).data;
  assert.equal(preview.count, 2);
  assert.deepEqual(preview.monitors.map(m => m.id).sort(), ['alpha', 'beta', 'gamma']);
  const filtered = await (await post('json', filters)).json();
  assert.deepEqual(filtered.map(r => r.id), ['middle', 'lower']);
  const noResult = await (await post('json', { statuses: ['none'] })).json();
  assert.deepEqual(noResult.map(r => r.id), ['no-result']);
  const combined = await (await post('json', { ...filters, level: 'error', search: 'RESULT' })).json();
  assert.deepEqual(combined.map(r => r.id), ['lower']);
  assert.equal((await (await post('json')).json()).length, 1055);
  const csv = await post('csv', { monitorIds: ['alpha'] });
  assert.match(csv.headers.get('content-disposition'), /attachment/);
  assert.match(await csv.text(), /"' =fixture, ""A"""/);
  for (const filter of [{ from: iso(1), until: iso(0) }, { from: 'not-a-date' }, { statuses: ['bogus'] }, { monitorIds: 'alpha' }]) {
    assert.equal((await post('csv', filter)).status, 400);
  }
  assert.equal((await post('html')).status, 400);
});

test('completion-only scheduled storage preserves live starts, manual audit pairs and the default mode', async () => {
  assert.throws(() => createMonitorService({ scheduledCheckLogs: 'invalid' }));
  for (const mode of [undefined, 'completed']) {
    const storage = createMemoryStorage();
    const svc = createMonitorService({ storage, scheduledCheckLogs: mode, customProbes: { fixture: { title: 'Fixture', check: async () => ({ ok: true }) } } });
    const monitor = await svc.create({ name: 'Fixture', probe: { type: 'custom', adapter: 'fixture' } });
    const data = await storage.read();
    data.monitors[0].nextRunAt = new Date(0).toISOString();
    await storage.write(data);
    await svc.runDue();
    const { items } = await svc.logs({ monitorId: monitor.id });
    const events = items.map(r => r.event);
    assert.equal(events.includes('check.started.scheduled'), mode !== 'completed');
    for (const event of ['check.completed.scheduled','check.started.manual','check.completed.manual']) assert.ok(events.includes(event));
    assert.ok((await svc.liveSnapshot()).activities.some(e => e.origin === 'scheduled' && e.kind === 'check.started'));
  }
});
