import { createMonitorService } from '@hakbarezoghli/swagger-monitor';

const monitor = createMonitorService({ dataDir: './.private/monitors' });
const spec = await monitor.loadSpec('https://fakerestapi.azurewebsites.net/swagger/v1/swagger.json');
const operation = spec.operations.find(item => item.method === 'GET' && item.path === '/api/v1/Activities');
const check = await monitor.create({
  name: 'FakeREST Activities', sourceUrl: spec.sourceUrl, serverUrl: spec.servers[0].url,
  operation, intervalSeconds: 60, timeoutSeconds: 10, expectedStatus: '200',
});
console.log({ id: check.id, status: check.result?.status });
const stop = monitor.startScheduler();
process.once('SIGINT', () => void stop());
// Keep this example process alive; the library scheduler itself is unref'ed.
const keepAlive = setInterval(() => {}, 60_000);
process.once('SIGINT', () => clearInterval(keepAlive));
