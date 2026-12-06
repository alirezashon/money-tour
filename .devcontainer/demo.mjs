import { createServer } from 'node:http';
import { mkdir, access, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createMonitorHandler } from 'money-tour/server';

const { CODESPACES, CODESPACE_NAME, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN, GITHUB_USER } = process.env;
if (CODESPACES !== 'true' || !/^[a-z0-9-]+$/.test(CODESPACE_NAME ?? '') ||
    !/^[a-z0-9.-]+$/.test(GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN ?? '') || !GITHUB_USER) {
  throw new Error('Open this demo in a personal GitHub Codespace.');
}

const port = 4310;
const publicOrigin = `https://${CODESPACE_NAME}-${port}.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}`;
const dataDir = resolve('.private', 'codespaces-demo');
const hostnames = new Set([new URL(publicOrigin).host, `localhost:${port}`, `127.0.0.1:${port}`]);
const monitor = createMonitorHandler({
  basePath: '/monitor', publicOrigin, dataDir, publicStatus: false,
  // The private Codespaces port authenticates its owner before forwarding to loopback.
  authorize: () => ({ subject: GITHUB_USER, permissions: ['read', 'run', 'manage'] }),
});

const server = createServer(async (req, res) => {
  if (!hostnames.has(req.headers.host)) { res.writeHead(403).end(); return; }
  // Codespaces rewrites the Origin of same-origin module loads and API writes to its loopback upstream.
  if (req.headers['sec-fetch-site'] === 'same-origin' &&
      req.headers.host === `localhost:${port}` && req.headers.origin === `https://localhost:${port}`) {
    req.headers.origin = publicOrigin;
  }
  if (req.url === '/' && req.method === 'GET') {
    // Establish this origin after GitHub's sign-in before entering the CSRF-protected dashboard.
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end('<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/monitor/"><title>Money Tour</title><a href="/monitor/">Open Money Tour</a></html>');
    return;
  }
  try {
    if (!await monitor.handle(req, res)) res.writeHead(404).end();
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});

await new Promise((ready, reject) => {
  server.once('error', reject);
  server.listen(port, '127.0.0.1', ready);
});
async function close() {
  server.close();
  await monitor.close();
}
process.once('SIGTERM', close);
process.once('SIGINT', close);

// Seed once per workspace, including when its owner later deletes the example.
await mkdir(dataDir, { recursive: true, mode: 0o700 });
const marker = join(dataDir, 'demo-initialized');
try {
  await access(marker);
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
  const name = 'Money Tour documentation';
  if (!(await monitor.service.list()).some(item => item.name === name)) {
    await monitor.service.asActor(GITHUB_USER, () => monitor.service.create({
      name, intervalSeconds: 300, timeoutSeconds: 10, expectedStatus: '2xx',
      probe: { type: 'http', target: 'https://alirezashon.github.io/money-tour/' },
    }));
  }
  await writeFile(marker, '', { mode: 0o600 });
}
