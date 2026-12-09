import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes, createHmac } from 'node:crypto';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:tls';
import { createMonitorService, createMemoryStorage } from '../dist/index.js';
import { createEmailNotifier, verifyNotificationWebhook } from '../dist/email.js';
import { createEmailWebhookHandler } from '../dist/email-webhook.js';

const check = {name:'Queue health',probe:{type:'custom',adapter:'queue'}};
test('host defaults, category, per-monitor policy, maintenance, acknowledgement and recovery',async()=>{
  const events=[];
  let ok=false;
  const service=createMonitorService({storage:createMemoryStorage(),notificationDefaults:{failures:4},categoryPolicies:{billing:{failures:2}},
    notify:async notice=>events.push(notice),customProbes:{queue:{title:'Queue',check:async()=>({ok})}}});
  const m=await service.create({...check,notificationPolicy:{category:'billing'}});
  assert.deepEqual(events,[]);
  await service.run(m.id);
  await service.asActor('operator-a',()=>service.updateSettings(m.id,{acknowledgeIncident:events[0].incidentId}));
  assert.equal((await service.run(m.id)).incident.acknowledgedBy,'operator-a');
  ok=true;
  await service.run(m.id);
  assert.deepEqual(events.map(e=>[e.event,e.category]),[['failure','billing'],['recovery','billing']]);
  assert.equal(events[0].incidentId,events[1].incidentId);
  assert.equal((await service.list())[0].incident,undefined);
  await assert.rejects(service.updateSettings(m.id,{acknowledgeIncident:events[0].incidentId}));
  await service.updateSettings(m.id,{notificationPolicy:{maintenanceUntil:new Date(Date.now()+360000).toISOString(),failures:1}});
  ok=false; await service.run(m.id); ok=true; await service.run(m.id);
  assert.equal(events.length,2);
  ok=false;await service.run(m.id);
  await service.updateSettings(m.id,{notificationPolicy:{events:['failure'],failures:1}});
  await service.run(m.id);ok=true;await service.run(m.id);
  assert.equal(events.length,3);
  assert.equal(events[2].category,'application');
  await service.updateSettings(m.id,{notificationPolicy:{channels:[],failures:1}});
  ok=false;await service.run(m.id);ok=true;await service.run(m.id);
  assert.equal(events.length,3);
  for(const policy of [{failures:0},{category:'../any'},{channels:['sms']},{owner:'a\nb'}])
    await assert.rejects(service.updateSettings(m.id,{notificationPolicy:policy}));
});

test('retry survives a restart without repeating checks or reordering recovery',async()=>{
  const storage=createMemoryStorage();
  let ok=false, available=false;const attempts=[];
  const options={storage,customProbes:{queue:{title:'Queue',check:async()=>({ok})}},notify:async e=>{attempts.push(e);if(!available)throw Error('sensitive transport detail');}};
  const one=createMonitorService(options);
  const m=await one.create(check);
  assert.equal(m.pendingNotifications,undefined);
  ok=true;await one.run(m.id);
  const data=await storage.read();
  assert.equal(data.monitors[0].pendingNotifications.length,2);
  data.monitors[0].pendingNotifications[0].dueAt=0;
  await storage.write(data);
  const two=createMonitorService(options);available=true;
  await Promise.all([two.runDue(),two.runDue()]);
  await two.runDue();
  assert.deepEqual(attempts.map(e=>e.event),['failure','failure','recovery']);
  assert.equal(attempts[0].id,attempts[1].id);
  assert.ok(!JSON.stringify(await two.logs()).includes('sensitive transport detail'));
});

function notice(){return {id:randomUUID(),incidentId:randomUUID(),category:'billing',at:new Date().toISOString(),event:'failure',monitor:{id:randomUUID(),name:'Billing worker'}};}
test('signed receiver authenticates exact bytes, enforces freshness and size, and handles replay across restarts',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'mail-hook-'));t.after(()=>rm(folder,{recursive:true,force:true}));
  const secret=randomBytes(40).toString('hex');const event=notice();const delivered=[];
  const opts={secret,receiptFile:join(folder,'receipts.sqlite'),notify:async n=>delivered.push(n)};
  const post=(n,sig,extras={})=>{const raw=JSON.stringify(n);return new Request('http://localhost/incoming',{method:'POST',headers:{'content-type':'application/json','x-swagger-monitor-signature':sig??'sha256='+createHmac('sha256',secret).update(raw).digest('hex'),...extras},body:raw});};
  let h=createEmailWebhookHandler(opts);
  try {
    assert.equal((await h.handle(post(event,'invalid'))).status,401);
    assert.equal((await h.handle(post({...event,at:'2020-01-01T00:00:00Z'}))).status,401);
    assert.equal((await h.handle(post({...event,extra:'x'.repeat(66000)}))).status,413);
    assert.equal((await h.handle(post({...event,to:'outside@example.com',password:'ignored'}))).status,204);
    assert.deepEqual(delivered,[event]);
  } finally {h.close();}
  h=createEmailWebhookHandler(opts);
  try { assert.equal((await h.handle(post(event))).status,204);assert.equal(delivered.length,1); }
  finally {h.close();}
  const failing=createEmailWebhookHandler({...opts,notify:async()=>{throw Error('smtp');}});
  const another=notice();
  try {assert.equal((await failing.handle(post(another))).status,503);}finally{failing.close();}
  const retry=createEmailWebhookHandler(opts);
  try {assert.equal((await retry.handle(post(another))).status,204);}finally{retry.close();}
  assert.equal(verifyNotificationWebhook(Buffer.from('{}'),'no',secret),null);
});

test('SMTP negotiates TLS, authenticates, routes the category and threads recovery',async t=>{
  const cert=await readFile(new URL('./fixtures/localhost-cert.pem',import.meta.url));
  const key=await readFile(new URL('./fixtures/localhost-key.pem',import.meta.url));const mail=[];const recipients=[];
  const smtp=createServer({key,cert},socket=>{
    socket.write('220 localhost ESMTP\r\n');socket.setEncoding('utf8');let buf='',inData=false,body=[];
    socket.on('data',chunk=>{
      buf+=chunk;let i;
      while((i=buf.indexOf('\r\n'))!==-1){const line=buf.slice(0,i);buf=buf.slice(i+2);
        if(inData && line!=='.'){body.push(line);continue;}
        if(inData){inData=false;mail.push(body.join('\n'));body=[];socket.write('250 queued\r\n');continue;}
        if(line.startsWith('EHLO'))socket.write('250-localhost\r\n250 AUTH PLAIN\r\n');
        else if(line.startsWith('AUTH PLAIN'))socket.write('235 OK\r\n');
        else if(line==='DATA'){inData=true;socket.write('354 End data\r\n');}
        else if(line==='QUIT')socket.end('221 Bye\r\n');
        else{if(line.startsWith('RCPT TO:'))recipients.push(line);socket.write('250 OK\r\n');}
      }
    });
  });
  await new Promise(resolve=>smtp.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>smtp.close(resolve)));
  const send=createEmailNotifier({host:'localhost',port:smtp.address().port,tlsCa:cert.toString(),user:'fixture',password:'fixture-only',from:'alerts@example.com',to:['default@example.com'],routes:{billing:['billing@example.com']}});
  let healthy = true;
  const service = createMonitorService({ storage: createMemoryStorage(), notify: send,
    customProbes: { queue: { title: 'Queue', check: async () => ({ ok: healthy }) } } });
  const monitor = await service.create({ ...check, notificationPolicy: { category: 'billing' } });
  healthy = false;
  const failed = await service.run(monitor.id);
  healthy = true;
  await service.run(monitor.id);
  assert.equal((await service.logs({ event: 'notification.delivered' })).items.length, 2);
  assert.deepEqual(recipients,['RCPT TO:<billing@example.com>','RCPT TO:<billing@example.com>']);
  assert.match(mail[1],new RegExp('In-Reply-To: <'+failed.incident.id));assert.ok(mail[0].includes('X-Money-Tour-Category: billing'));
});
