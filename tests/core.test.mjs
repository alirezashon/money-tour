import {publicTransport} from '../dist/core/public-transport.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHmac } from 'node:crypto';
import { createMonitorService, loadOpenApiDocument, parseOpenApiDocument, resolveOpenApiUrl, validateMonitorConfiguration, buildCurlCommand } from '../dist/index.js';
import { document, sourceUrl, configuration } from './helpers.mjs';

const parsed = parseOpenApiDocument(document, sourceUrl);
const operation = parsed.operations[0];
async function setup(t) {
  const dataDir = await mkdtemp(join(tmpdir(), 'swagger-monitor-test-'));
  t.after(() => rm(dataDir, { recursive: true, force: true }));
  return { dataDir, service: createMonitorService({ dataDir }) };
}

test('OpenAPI 3 resolves local refs and operation security overrides', () => {
  assert.equal(parsed.operations.length, 2);
  assert.equal(operation.parameters[0].type, 'integer');
  assert.equal(operation.responses[0].description, 'Success');
  assert.equal(operation.requiresAuth, false);
  assert.equal(parsed.operations[1].requiresAuth, true);
});
test('Swagger 2 host, basePath and parameter types are preserved', () => {
  const result = parseOpenApiDocument({ swagger: '2.0', host: 'petstore.swagger.io', basePath: '/v2', schemes: ['https'], info: {}, paths: { '/pet': { get: { parameters: [{ name: 'status', in: 'query', type: 'array' }] } } } }, sourceUrl);
  assert.equal(result.servers[0].url, 'https://petstore.swagger.io/v2');
  assert.equal(result.operations[0].parameters[0].type, 'array');
});
test('server variables, relative URLs and per-operation servers resolve against the spec', () => {
  const result = parseOpenApiDocument({ openapi: '3.1.0', paths: { '/health': { get: { servers: [{ url: '../other' }] } } }, servers: [{ url: '/{version}', variables: { version: { default: 'v3' } } }] }, 'https://example.com/docs', 'https://example.com/api/openapi.json');
  assert.equal(result.servers[0].url, 'https://example.com/v3');
  assert.equal(result.operations[0].serverUrl, 'https://example.com/other');
});
test('invalid specs are rejected and cyclic refs terminate', () => {
  assert.throws(() => parseOpenApiDocument({ paths: {} }, sourceUrl));
  assert.doesNotThrow(() => parseOpenApiDocument({ openapi: '3.0.0', paths: { '/cycle': { $ref: '#/paths/~1cycle' } } }, sourceUrl));
  assert.equal(resolveOpenApiUrl('https://example.com/docs/admin'), 'https://example.com/openapi.json');
  assert.equal(resolveOpenApiUrl('https://example.com/v3/api-docs'), 'https://example.com/v3/api-docs');
});
test('only read-only methods, declared parameters and safe headers are accepted', async () => {
  const input = configuration(operation);
  await assert.rejects(validateMonitorConfiguration({ ...input, operation: { ...operation, method: 'POST' } }));
  await assert.rejects(validateMonitorConfiguration({ ...input, pathParameters: {} }));
  await assert.rejects(validateMonitorConfiguration({ ...input, queryParameters: { unknown: 'x' } }));
  await assert.rejects(validateMonitorConfiguration({ ...input, headers: { 'X-HTTP-Method-Override': 'DELETE' } }));
  await assert.rejects(validateMonitorConfiguration({ ...input, headers: { Authorization: 'x\r\ny' } }));
  await assert.rejects(validateMonitorConfiguration({ ...input, intervalSeconds: 1 }));
  await assert.rejects(validateMonitorConfiguration({ ...input, serverUrl: 'http://127.0.0.1' }));
  await assert.rejects(validateMonitorConfiguration({ ...input, serverUrl: 'http://250.1.2.3' }));
  assert.equal((await validateMonitorConfiguration(input)).operation.method, 'GET');
});
test('cURL encodes parameter values and quotes shell strings', () => {
  const curl = buildCurlCommand({ ...configuration(operation), pathParameters: { id: 'a/b' }, headers: { 'x-test': "it's fine" } });
  assert.ok(curl.includes('/pets/a%2Fb?expand=owner'));
  assert.ok(curl.includes("it'\\''s fine"));
});
test('loads YAML and discovers a relative spec URL through Swagger UI redirects', async t => {
  t.mock.method(publicTransport, 'fetch', async url => {
    const path = new URL(url).pathname;
    if (path === '/docs/') return new Response('', { status: 302, headers: { location: '/swagger/index.html' } });
    if (path === '/swagger/index.html') return new Response('<html><script src="./swagger-initializer.js"></script></html>');
    if (path === '/swagger/swagger-initializer.js') return new Response('SwaggerUIBundle({url: "./api.yaml"})');
    return new Response('openapi: 3.0.3\ninfo:\n  title: YAML API\n  version: "1"\npaths:\n  /ping:\n    get:\n      responses:\n        "200":\n          description: pong');
  });
  const spec = await loadOpenApiDocument('https://93.184.216.34/docs/');
  assert.equal(spec.title, 'YAML API');
  assert.equal(spec.specUrl, 'https://93.184.216.34/swagger/api.yaml');
  assert.equal(spec.operations[0].path, '/ping');
});
test('oversized documents and redirects to private networks are rejected', async t => {
  t.mock.method(publicTransport, 'fetch', async () => new Response('{}', { headers: { 'content-length': '6000000' } }));
  await assert.rejects(loadOpenApiDocument(sourceUrl), /حجم/);
  t.mock.method(publicTransport, 'fetch', async () => new Response('', { status: 302, headers: { location: 'http://127.0.0.1/openapi.json' } }));
  await assert.rejects(loadOpenApiDocument(sourceUrl));
});
test('preview records response status without saving a monitor', async t => {
  const { service } = await setup(t);
  t.mock.method(publicTransport, 'fetch', async () => new Response('{}', { status: 200 }));
  assert.equal((await service.preview(configuration(operation))).status, 'up');
  assert.equal((await service.preview({ ...configuration(operation), expectedStatus: '201' })).status, 'down');
  assert.deepEqual(await service.list(), []);
});
test('connection failures become a down result and do not expose transport errors', async t => {
  const { service } = await setup(t);
  t.mock.method(publicTransport, 'fetch', async () => { throw new Error('sensitive-transport-detail'); });
  const result = await service.preview(configuration(operation));
  assert.equal(result.status, 'down');
  assert.equal(result.statusCode, null);
  assert.ok(!JSON.stringify(result).includes('sensitive-transport-detail'));
});
test('encrypted persistence, restart, isolation, redaction and concurrent writes', async t => {
  const { service, dataDir } = await setup(t);
  t.mock.method(publicTransport, 'fetch', async () => new Response('{}'));
  const [first, second] = await Promise.all([
    service.create({ ...configuration(operation), headers: { Authorization: 'Bearer test-credential' } }),
    service.create(configuration(operation)),
  ]);
  assert.equal(first.hasCredentials, true);
  assert.ok(!JSON.stringify(first).includes('test-credential'));
  const encrypted = await readFile(join(dataDir, 'monitors.enc'), 'utf8');
  assert.ok(!encrypted.includes('test-credential'));
  assert.equal((await createMonitorService({ dataDir }).list()).length, 2);
  assert.equal((await createMonitorService({ dataDir: join(dataDir, 'other') }).list()).length, 0);
  await assert.rejects(createMonitorService({ dataDir, encryptionKey: 'wrong-key' }).list());
  assert.equal((await service.setEnabled(first.id, false)).enabled, false);
  assert.equal(await service.remove(first.id), true);
  assert.equal(await service.remove(first.id), false);
  assert.equal((await service.list())[0].id, second.id);
  assert.ok(!(await readdir(dataDir)).some(file => file.endsWith('.lock')));
});
test('missing encryption key never overwrites the existing store', async t => {
  const { service, dataDir } = await setup(t);
  t.mock.method(publicTransport, 'fetch', async () => new Response('{}'));
  await service.create(configuration(operation));
  await unlink(join(dataDir, 'storage.key'));
  const before = await readFile(join(dataDir, 'monitors.enc'));
  await assert.rejects(service.create(configuration(operation)));
  assert.deepEqual(await readFile(join(dataDir, 'monitors.enc')), before);
});
test('failure/recovery webhooks fire only on transitions and have a valid HMAC', async t => {
  const { service } = await setup(t);
  let status = 500;
  const deliveries = [];
  t.mock.method(publicTransport, 'fetch', async (url, init) => {
    if (String(url).includes('/webhook')) { deliveries.push(init); return new Response('{}'); }
    return new Response('{}', { status });
  });
  const item = await service.create({ ...configuration(operation), webhookUrl: 'https://93.184.216.34/webhook', webhookSecret: 'test-signature-key' });
  await service.run(item.id);
  status = 200;
  await service.run(item.id);
  assert.equal(deliveries.length, 2);
  assert.deepEqual(deliveries.map(item => JSON.parse(item.body).event), ['failure', 'recovery']);
  assert.equal(deliveries[0].headers['x-swagger-monitor-signature'], 'sha256=' + createHmac('sha256', 'test-signature-key').update(deliveries[0].body).digest('hex'));
});
test('scheduler executes due monitors and stops cleanly', async t => {
  const { service } = await setup(t);
  let calls = 0;
  t.mock.method(publicTransport, 'fetch', async () => { calls++; return new Response('{}'); });
  const item = await service.create(configuration(operation));
  await service.setEnabled(item.id, false);
  await service.runDue();
  assert.equal(calls, 1);
  await service.setEnabled(item.id, true);
  const stop = service.startScheduler(100);
  await new Promise(resolve => setTimeout(resolve, 170));
  await stop();
  assert.equal(calls, 2);
  await assert.rejects(service.run('../bad'));
});
