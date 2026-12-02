import assert from 'node:assert/strict';
import { writeFile, mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMonitorServer } from '../dist/server.js';

const dataDir = process.argv[2] ? null : await mkdtemp(join(tmpdir(), 'monitor-live-online-'));
const app = dataDir ? await createMonitorServer({ port: 0, dataDir, scheduler: false }) : null;
const base = process.argv[2] ?? app.url;
const controller = new AbortController();
const deadline = setTimeout(() => controller.abort(), 20000);
try {
  const specResponse = await fetch(base + '/api/monitor/spec?url=' + encodeURIComponent('https://httpbin.org/spec.json'));
  assert.equal(specResponse.status, 200);
  const spec = (await specResponse.json()).data;
  const operation = spec.operations.find(item => item.method === 'GET' && item.path === '/delay/{delay}');
  assert.ok(operation);
  const stream = await fetch(base + '/api/monitor/live', { signal: controller.signal });
  assert.equal(stream.status, 200);
  const reader = stream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  async function nextSnapshot() {
    while (true) {
      const boundary = buffer.indexOf('\n\n');
      if (boundary >= 0) {
        const frame = buffer.slice(0, boundary); buffer = buffer.slice(boundary + 2);
        const data = frame.split('\n').find(line => line.startsWith('data: '));
        if (data) return JSON.parse(data.slice(6));
      } else {
        const chunk = await reader.read();
        assert.equal(chunk.done, false);
        buffer += decoder.decode(chunk.value, { stream: true });
      }
    }
  }
  await nextSnapshot();
  const name = `آزمایش زندهٔ آنلاین ${Date.now()}`;
  const preview = fetch(base + '/api/monitor/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, sourceUrl: spec.sourceUrl, serverUrl: spec.servers[0].url, operation, pathParameters: { delay: '5' }, timeoutSeconds: 10 }) });
  let sawRunning = false;
  let completed;
  while (!completed) {
    const snapshot = await nextSnapshot();
    sawRunning ||= snapshot.activeChecks.some(item => item.monitor.name === name);
    completed = snapshot.activities.find(item => item.monitor.name === name && item.kind === 'check.completed');
  }
  const result = (await (await preview).json()).data.result;
  assert.equal(sawRunning, true);
  assert.equal(result.statusCode, 200);
  assert.equal(completed.result.statusCode, 200);
  assert.equal(completed.origin, 'preview');
  await reader.cancel();
  const report = { checkedAt: new Date().toISOString(), operation: 'GET https://httpbin.org/delay/5', runningEvent: 'passed', completedEvent: 'passed', statusCode: result.statusCode, latencyMs: result.latencyMs, persistedMonitorCreated: false };
  await mkdir('output', { recursive: true });
  await writeFile('output/live-online-test-report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  clearTimeout(deadline); controller.abort();
  await app?.close();
  if (dataDir) await rm(dataDir, { recursive: true, force: true });
}
