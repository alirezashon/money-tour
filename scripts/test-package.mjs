import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
// Resolve npm's entry point without a shell so paths and arguments stay literal on Windows.
const npmCli = join(process.execPath, '..', 'node_modules', 'npm', 'bin', 'npm-cli.js');
function npm(args, cwd) {
  const result = spawnSync(process.execPath, [npmCli, ...args], { cwd, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('Package command failed: ' + result.stderr.slice(0, 1000));
  return result.stdout;
}
const temporary = await mkdtemp(join(tmpdir(), 'swagger-monitor-consumer-'));
try {
  const packed = JSON.parse(npm(['pack', '--ignore-scripts', '--json', '--pack-destination', temporary], process.cwd()))[0];
  assert.ok(packed.files.some(file => file.path === 'dist/index.d.ts'));
  assert.ok(packed.files.some(file => file.path === 'dist/public/app.js'));
  for(const path of ['src/index.ts','docs/storage.md','docs/integration.md','docs/probes.md','LICENSE','docs/licenses/Vazirmatn-OFL.txt','scripts/build.mjs'])assert.ok(packed.files.some(file=>file.path===path),path);
  assert.ok(!packed.files.some(file => /(?:^|\/)(?:output|tests)(?:\/|$)|\.pem$/.test(file.path)));
  assert.ok(!packed.files.some(file => /(?:^|\/)(?:\.private|\.env|storage\.key|node_modules)(?:\/|$)/.test(file.path)));
  await writeFile(join(temporary, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  npm(['install', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', join(temporary, packed.filename)], temporary);
  await writeFile(join(temporary, 'check.mjs'), `import assert from 'node:assert/strict';
import { createMonitorService, createMemoryStorage, parseOpenApiDocument } from '@hakbarezoghli/swagger-monitor';
import { createMonitorServer } from '@hakbarezoghli/swagger-monitor/server';
import {createRequire} from 'node:module';
assert.equal(typeof createRequire(import.meta.url)('@hakbarezoghli/swagger-monitor/server').createMonitorHandler,'function');
assert.equal(typeof createMonitorService, 'function');
assert.equal(parseOpenApiDocument({openapi:'3.0.0', paths:{}}, 'https://example.com/openapi.json').operations.length, 0);
const app = await createMonitorServer({port:0, scheduler:false, dataDir:'./store'});
try { for (const path of ['/', '/status', '/logs', '/app.js', '/theme.js', '/styles.css', '/api/config', '/api/logs']) assert.equal((await fetch(app.url + path)).status, 200); } finally { await app.close(); }
const service=createMonitorService({storage:createMemoryStorage(),customProbes:{test:{title:'Test',async check(){return {ok:true};}}}});
const saved=await service.create({name:'Installed custom probe',probe:{type:'custom',adapter:'test'}});assert.equal(saved.result.status,'up');assert.ok((await service.logs()).items.length>=3);
console.log('Installed package imports and dashboard passed.');`);
  const consumer = spawnSync(process.execPath, ['check.mjs'], { cwd: temporary, encoding: 'utf8' });
  assert.equal(consumer.status, 0, consumer.stderr);
  const cli = spawnSync(process.execPath, [join(temporary, 'node_modules', '@hakbarezoghli', 'swagger-monitor', 'dist', 'cli.js'), '--help'], { encoding: 'utf8' });
  assert.equal(cli.status, 0);
  assert.ok(cli.stdout.includes('swagger-monitor'));
  await mkdir('output', { recursive: true });
  const report = { checkedAt: new Date().toISOString(), package: packed.name, version: packed.version, files: packed.files.length, size: packed.size, installedWith: '--omit=dev', imports: 'passed', cli: 'passed', dashboard: 'passed' };
  await writeFile('output/package-test-report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally { await rm(temporary, { recursive: true, force: true }); }
