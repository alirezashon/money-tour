import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMonitorHandler, createMonitorServer, normalizeBasePath } from '../dist/server.js';

test('mounted monitor leaves host routes, headers and POST bodies intact', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'monitor-mount-'));
  const monitors = ['/monitor', '/monit'].map(basePath => createMonitorHandler({ basePath, dataDir: join(dataDir, basePath.slice(1)), accessToken: 'test-only', scheduler: false }));
  const server = createServer(async (req, res) => {
    for (const monitor of monitors) if (await monitor.handle(req, res)) return;
    let body = ''; for await (const chunk of req) body += chunk;
    res.setHeader('x-host-app', 'preserved');
    res.end(JSON.stringify({ url: req.url, method: req.method, body }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => { for (const monitor of monitors) await monitor.close(); await new Promise(resolve => server.close(resolve)); await rm(dataDir, { recursive: true, force: true }); });
  for (const path of ['/', '/api/orders', '/api/config', '/status', '/healthz', '/app.js', '/monitoring', '/monitor-other', '/monitors/api']) {
    const result = await fetch(origin + path, { method: 'POST', body: 'host payload' });
    assert.equal(result.headers.get('x-host-app'), 'preserved', path);
    assert.equal(result.headers.get('content-security-policy'), null, path);
    assert.deepEqual(await result.json(), { url: path, method: 'POST', body: 'host payload' });
  }
  const cookies = [];
  for (const monitor of monitors) {
    const base = origin + monitor.basePath;
    const redirect = await fetch(base + '?tab=overview', { redirect: 'manual' });
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get('location'), monitor.basePath + '/?tab=overview');
    for (const route of ['/', '/status', '/app.js', '/styles.css', '/theme.js', '/healthz', '/api/config']) assert.equal((await fetch(base + route)).status, 200, route);
    const html = await (await fetch(base + '/')).text();
    assert.ok(html.includes(`content="${monitor.basePath}"`));
    for (const asset of ['app.js', 'styles.css']) {
      const url = html.match(new RegExp('(?:src|href)="([^"]*/' + asset.replace('.', '\\.') + '\\?v=[a-f0-9]{12})"'))?.[1];
      assert.equal(url?.split('?')[0], monitor.basePath + '/' + asset);
      assert.equal((await fetch(new URL(url, base))).status, 200);
    }
    assert.ok(!html.includes('__MONITOR_BASE_PATH__'));
    const config = (await (await fetch(base + '/api/config')).json()).data;
    assert.equal(config.basePath, monitor.basePath);
    const login = await fetch(base + '/api/session', { method: 'POST', body: JSON.stringify({ token: 'test-only' }) });
    const cookie = login.headers.get('set-cookie');
    assert.ok(cookie.includes(`Path=${monitor.basePath}/;`));
    cookies.push(cookie.split(';')[0]);
    assert.equal((await fetch(base + '/api/monitor', { headers: { cookie: cookies.at(-1) } })).status, 200);
  }
  assert.notEqual(cookies[0].split('=')[0], cookies[1].split('=')[0]);
  assert.equal((await fetch(origin + '/monit/api/monitor', { headers: { cookie: cookies[0] } })).status, 401);
});

test('custom nested prefix, public origin and Secure session cookies work behind a proxy', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'monitor-proxy-'));
  const app = await createMonitorServer({ port: 0, basePath: '/tools/monit/', publicOrigin: 'https://app.example.test', accessToken: 'test-only', dataDir, scheduler: false });
  t.after(async () => { await app.close(); await rm(dataDir, { recursive: true, force: true }); });
  assert.equal(app.basePath, '/tools/monit');
  assert.equal((await fetch(app.origin + '/')).status, 404);
  const login = await fetch(app.url + '/api/session', { method: 'POST', headers: { origin: 'https://app.example.test' }, body: JSON.stringify({ token: 'test-only' }) });
  assert.equal(login.status, 200);
  assert.match(login.headers.get('set-cookie'), /; Secure$/);
  assert.equal((await fetch(app.url + '/api/config', { headers: { origin: 'https://unrelated.example' } })).status, 403);
});

test('base path validation rejects unsafe prefixes and supports explicit dedicated root', () => {
  assert.equal(normalizeBasePath(), '/monitor');
  assert.equal(normalizeBasePath('/monit/'), '/monit');
  assert.equal(normalizeBasePath('/'), '');
  for (const value of ['', 'monitor', '//example.com', '/a//b', '/a/../b', '/a?x=1', '/%2f', '/<script>', '/a#b']) assert.throws(() => normalizeBasePath(value));
  assert.throws(() => createMonitorHandler(), /accessToken/);
});
