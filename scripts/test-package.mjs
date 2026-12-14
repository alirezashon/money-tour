import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
// Resolve npm's entry point without a shell so paths and arguments stay literal on Windows.
const npmCli = join(process.execPath, '..', 'node_modules', 'npm', 'bin', 'npm-cli.js');
function npm(args, cwd) {
  const result = spawnSync(process.execPath, [npmCli, ...args], { cwd, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('Package command failed: ' + result.stderr.slice(0, 1000));
  return result.stdout;
}
const temporary = await mkdtemp(join(process.env.MONEY_TOUR_TEST_TMP ?? tmpdir(), 'swagger-monitor-consumer-'));
try {
  const packed = JSON.parse(npm(['pack', '--ignore-scripts', '--json', '--pack-destination', temporary], process.cwd()))[0];
  assert.ok(packed.files.some(file => file.path === 'dist/index.d.ts'));
  assert.ok(packed.files.some(file => file.path === 'dist/public/app.js'));
  const files = new Set(packed.files.map(file => file.path));
  const allowed = new Set(['README.md', 'LICENSE', 'package.json']);
  for (const notice of await readdir('docs/licenses')) allowed.add('docs/licenses/' + notice);
  for (const required of allowed) assert.ok(files.has(required), 'Missing ' + required);
  for (const file of files) {
    const compiled = /^dist\/(?:core\/)?[\w-]+\.(?:js|d\.ts)$/.test(file);
    const asset = /^dist\/public\/(?:app\.(?:js|css)|styles\.css|theme\.js|index\.html|money-tour\.webp|fonts\/[\w-]+\.woff2)$/.test(file);
    assert.ok(allowed.has(file) || compiled || asset, 'Unexpected published file: ' + file);
  }
  await writeFile(join(temporary, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  npm(['install', '--omit=dev', '--no-audit', '--no-fund', join(temporary, packed.filename)], temporary);
  await writeFile(join(temporary, 'check.mjs'), `import assert from 'node:assert/strict';
import { createMonitorService, createMemoryStorage, parseOpenApiDocument } from 'money-tour';
import { createMonitorServer } from 'money-tour/server';
import { createEmailNotifier } from 'money-tour/email';
import { createEmailWebhookHandler } from 'money-tour/email-webhook';
assert.equal(typeof createEmailNotifier, 'function');
assert.equal(typeof createEmailWebhookHandler, 'function');
import {createRequire} from 'node:module';
import {readFile,readdir,access} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const packageRoot=new URL('./node_modules/money-tour/',import.meta.url);
const featureRoot=new URL('node_modules/.money-tour-features/',packageRoot);
const manifest=await readFile('./package.json','utf8'),lockfile=await readFile('./package-lock.json','utf8');
const packageMeta=JSON.parse(await readFile(new URL('package.json',packageRoot),'utf8'));
assert.deepEqual(Object.keys(packageMeta.dependencies),['ws']);
assert.ok(!(await readdir(new URL('dist/public/',packageRoot))).includes('fonts'));
for(const name of ['nodemailer','yaml','@fontsource-variable/vazirmatn','tailwindcss']) assert.throws(()=>require.resolve(name));
await assert.rejects(access(featureRoot));

assert.equal(typeof createRequire(import.meta.url)('money-tour/server').createMonitorHandler,'function');
assert.equal(typeof createMonitorService, 'function');
assert.equal(parseOpenApiDocument({openapi:'3.0.0', paths:{}}, 'https://example.com/openapi.json').operations.length, 0);
const app = await createMonitorServer({port:0, scheduler:false, dataDir:'./store'});
try { for (const path of ['/', '/status', '/logs', '/app.js', '/theme.js', '/styles.css', '/api/config', '/api/logs', '/telemetry', '/api/telemetry', '/metrics']) assert.equal((await fetch(app.url + path)).status, 200); } finally { await app.close(); }
const service=createMonitorService({storage:createMemoryStorage(),customProbes:{test:{title:'Test',async check(){return {ok:true};}}}});
const saved=await service.create({name:'Installed custom probe',probe:{type:'custom',adapter:'test'}});assert.equal(saved.result.status,'up');assert.ok((await service.logs()).items.length>=3);
await assert.rejects(access(featureRoot));
const features=await import(new URL('dist/features.js',packageRoot));
process.env.MONITOR_AUTO_INSTALL='false';
await assert.rejects(features.installFeature('email'));
delete process.env.MONITOR_AUTO_INSTALL;
const notifier=createEmailNotifier({host:'127.0.0.1',port:1,user:'test',password:'local-test-only',from:'test@example.com',to:['test@example.com']});
await assert.rejects(access(featureRoot));
const emailTasks=await Promise.all([features.installFeature('email'),features.installFeature('email')]);
assert.equal(emailTasks[0],emailTasks[1]);
await assert.rejects(notifier({id:'test',incidentId:'test',category:'general',event:'failure',at:new Date().toISOString(),monitor:{name:'test',id:'test'}}));
assert.equal(typeof (await features.loadFeature('yaml')).parse,'function');
const fontApp=await createMonitorServer({port:0,scheduler:false,font:'vazirmatn',storage:createMemoryStorage()});
try {
 const html=await (await fetch(fontApp.url+'/')).text();assert.ok(html.includes('/fonts/vazirmatn.css'));
 assert.equal((await fetch(fontApp.url+'/fonts/vazirmatn.css')).status,200);
 const font=await fetch(fontApp.url+'/fonts/vazirmatn-arabic-wght-normal.woff2');assert.equal(font.status,200);assert.ok((await font.arrayBuffer()).byteLength>1000);
}finally{await fontApp.close();}
assert.equal(await readFile('./package.json','utf8'),manifest);assert.equal(await readFile('./package-lock.json','utf8'),lockfile);
console.log('Clean install, lazy email/YAML, optional font and unchanged host manifests passed.');`);
  const consumer = spawnSync(process.execPath, ['check.mjs'], { cwd: temporary, encoding: 'utf8' });
  assert.equal(consumer.status, 0, consumer.stderr);
  const cli = spawnSync(process.execPath, [join(temporary, 'node_modules', 'money-tour', 'dist', 'cli.js'), '--help'], { encoding: 'utf8' });
  assert.equal(cli.status, 0);
  assert.ok(cli.stdout.includes('swagger-monitor'));
  await mkdir('output', { recursive: true });
  const report = { checkedAt: new Date().toISOString(), package: packed.name, version: packed.version, files: packed.files.length, size: packed.size, installedWith: '--omit=dev', imports: 'passed', cli: 'passed', dashboard: 'passed' };
  await writeFile('output/package-test-report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally { await rm(temporary, { recursive: true, force: true }); }
