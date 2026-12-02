import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMonitorService, createMemoryStorage } from '../dist/index.js';
import { createMonitorHandler, createMonitorServer } from '../dist/server.js';

const probe={name:'Database health',intervalSeconds:30,timeoutSeconds:1,probe:{type:'custom',adapter:'db',config:{password:'test-secret-do-not-log'}}};
const customProbes={db:{title:'Database',async check(){return {ok:true,metrics:{queryMs:1}};}}};

test('host sessions control all permissions; standalone token cannot bypass host authentication',async t=>{
  const monitor=createMonitorHandler({basePath:'/monit',storage:createMemoryStorage(),scheduler:false,customProbes,accessToken:'standalone-not-a-bypass',authorize:req=>{
    const role=req.headers['x-test-role'];if(!['reader','operator','admin'].includes(role))return null;
    return {subject:`test-${role}`,permissions:role==='admin'?['read','run','manage']:role==='operator'?['read','run']:['read']};
  }});
  const server=createServer(async(req,res)=>{if(await monitor.handle(req,res))return;res.end('host');});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${server.address().port}/monit`;
  t.after(async()=>{await monitor.close();await new Promise(resolve=>server.close(resolve));});
  assert.equal((await fetch(base+'/api/config')).status,401);
  assert.equal((await fetch(base+'/api/config',{headers:{authorization:'Bearer standalone-not-a-bypass'}})).status,401);
  assert.equal((await fetch(base+'/api/monitor/status')).status,401);
  const api=(role,path,method='GET',body)=>fetch(base+path,{method,headers:{'x-test-role':role,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  assert.equal((await api('reader','/api/logs')).status,200);
  assert.equal((await api('reader','/api/monitor/preview','POST',probe)).status,403);
  assert.equal((await api('operator','/api/monitor','POST',probe)).status,403);
  assert.equal((await api('operator','/api/monitor/preview','POST',probe)).status,200);
  const create=await api('admin','/api/monitor','POST',probe);assert.equal(create.status,201);const saved=(await create.json()).data;
  assert.equal((await api('reader',`/api/monitor/${saved.id}/run`,'POST')).status,403);
  assert.equal((await api('operator','/api/actions','POST',{action:'delete',ids:[saved.id]})).status,403);
  assert.equal((await api('admin',`/api/monitor/${saved.id}`,'PATCH',{name:'Renamed',intervalSeconds:40})).status,200);
  assert.equal((await api('operator',`/api/monitor/${saved.id}`,'PUT',probe)).status,403);
  const replacement=await api('admin',`/api/monitor/${saved.id}`,'PUT',{...probe,name:'Reconfigured'});assert.equal(replacement.status,200);const replaced=(await replacement.json()).data;assert.equal(replaced.id,saved.id);assert.equal(replaced.createdAt,saved.createdAt);assert.equal(replaced.result,null);assert.ok(!JSON.stringify(replaced).includes('test-secret-do-not-log'));
  const logs=(await(await api('reader','/api/logs')).json()).data.items;assert.ok(logs.some(row=>row.event==='monitor.created'&&row.actor==='test-admin'));assert.ok(logs.some(row=>row.event==='check.completed.preview'&&row.actor==='test-operator'));assert.ok(!JSON.stringify(logs).includes('test-secret-do-not-log'));
  assert.equal((await api('admin','/api/session','POST',{token:'standalone-not-a-bypass'})).status,403);
  const reject=await fetch(base+'/api/actions',{method:'POST',headers:{'x-test-role':'admin',origin:'https://other.example'},body:JSON.stringify({action:'delete',ids:[saved.id]})});assert.equal(reject.status,403);
  assert.equal(await(await fetch(base.replace('/monit','')+'/api/orders')).text(),'host');
});

test('opt-in public status loads its assets while management and logs stay private',async t=>{
  const app=await createMonitorServer({port:0,storage:createMemoryStorage(),scheduler:false,authorize:()=>null,publicStatus:true});t.after(()=>app.close());
  for(const path of ['/status','/api/config','/api/monitor/status','/app.js','/styles.css'])assert.equal((await fetch(app.url+path)).status,200,path);
  for(const path of ['/','/logs','/api/logs','/api/monitor'])assert.equal((await fetch(app.url+path)).status,401,path);
});
test('logs survive restart in encrypted storage, support filters/cursors, and keep removed monitor history',async t=>{
  const dataDir=await mkdtemp(join(tmpdir(),'monitor-history-'));t.after(()=>rm(dataDir,{recursive:true,force:true}));
  const monitor=createMonitorService({dataDir,customProbes});const saved=await monitor.create(probe);await monitor.setEnabled(saved.id,false);await monitor.remove(saved.id);await monitor.flush();
  const recovered=createMonitorService({dataDir,customProbes});const first=await recovered.logs({monitorId:saved.id,limit:2});assert.equal(first.items.length,2);assert.ok(first.nextCursor);const second=await recovered.logs({monitorId:saved.id,limit:2,before:first.nextCursor});assert.ok(second.items.every(row=>!first.items.some(item=>item.id===row.id)));
  const warnings=await recovered.logs({level:'warning'});assert.equal(warnings.items[0].event,'monitor.deleted');assert.equal((await recovered.logs({search:'no-match'})).items.length,0);
  const raw=await readFile(join(dataDir,'monitors.enc'),'utf8');assert.ok(!raw.includes('Database health'));assert.ok(!raw.includes('test-secret-do-not-log'));
});
test('shared custom storage serializes writers and log retention has a hard bound',async()=>{
  const storage=createMemoryStorage();const a=createMonitorService({storage,customProbes,maxLogs:100});const b=createMonitorService({storage,customProbes,maxLogs:100});
  const created=await Promise.all([a.create(probe),b.create({...probe,name:'Second'})]);assert.equal((await a.list()).length,2);
  for(let i=0;i<105;i++)await a.setEnabled(created[0].id,Boolean(i%2));assert.equal((await a.logs({limit:1000})).items.length,100);
  const result=await b.batch('run',created.map(item=>item.id));assert.ok(result.results.every(item=>item.ok));
});
test('custom probe deadlines abort and do not log secrets from thrown errors',async()=>{
  let aborted=false;const monitor=createMonitorService({storage:createMemoryStorage(),customProbes:{slow:{title:'Slow',async check(_,{signal}){await new Promise(resolve=>signal.addEventListener('abort',()=>{aborted=true;resolve();},{once:true}));throw new Error('hidden-driver-password');}}}});
  const result=await monitor.preview({...probe,probe:{type:'custom',adapter:'slow'}});assert.equal(result.status,'down');assert.equal(aborted,true);assert.ok(!JSON.stringify(await monitor.logs()).includes('hidden-driver-password'));
});
test('heartbeat API uses its scoped token independently of dashboard authentication',async t=>{
  const app=await createMonitorServer({port:0,storage:createMemoryStorage(),scheduler:false,accessToken:'dashboard-only'});t.after(()=>app.close());
  const token='heartbeat-token-unique-1234567890';const saved=await app.service.create({name:'Cron',probe:{type:'heartbeat',token}});
  const route=app.url+`/api/monitor/${saved.id}/heartbeat`;
  assert.equal((await fetch(route,{method:'POST',headers:{'x-monitor-heartbeat-token':'wrong'}})).status,401);
  assert.equal((await fetch(route,{method:'POST',headers:{'x-monitor-heartbeat-token':token}})).status,200);
  assert.equal((await fetch(app.url+'/api/logs',{headers:{'x-monitor-heartbeat-token':token}})).status,401);
});
