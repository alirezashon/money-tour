import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer as httpServer } from 'node:http';
import { createServer as tcpServer } from 'node:net';
import { createServer as tlsServer } from 'node:tls';
import { createServer as http2Server } from 'node:http2';
import { createSocket } from 'node:dgram';
import { Resolver } from 'node:dns/promises';
import { mkdtemp, writeFile, rm, readFile, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocketServer } from 'ws';
import { createMonitorService, createMemoryStorage } from '../dist/index.js';

const service = (options={}) => createMonitorService({ storage:createMemoryStorage(),allowedHosts:['127.0.0.1','localhost'],...options });
const config=(type,extra={})=>({name:'Probe test',timeoutSeconds:1,intervalSeconds:30,probe:{type,...extra}});
async function listen(t,server){await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));return server.address().port;}

test('manual HTTP works without Swagger, validates content, status, JSON and never follows redirects',async t=>{
  let calls=0;const port=await listen(t,httpServer((req,res)=>{calls++;if(req.url==='/redirect'){res.writeHead(302,{location:'http://localhost/private'});res.end();return;}res.setHeader('content-type','application/json');res.end(JSON.stringify({status:'ok',method:req.method}));}));
  const monitor=service();const input=config('http',{target:`http://127.0.0.1:${port}/health?secret=hidden`,contains:'ok',jsonPath:'status',jsonEquals:'"ok"'});
  assert.equal((await monitor.preview(input)).status,'up');
  const saved=await monitor.create(input);assert.equal(saved.sourceUrl,'');assert.equal(saved.probeType,'http');assert.ok(!JSON.stringify(saved).includes('secret='));
  assert.equal((await monitor.preview({...input,expectedStatus:'404'})).status,'down');
  assert.equal((await monitor.preview(config('http',{target:`http://127.0.0.1:${port}/redirect` }))).status,'down');assert.equal(calls,4);
  await assert.rejects(monitor.preview(config('http',{target:`http://127.0.0.1:${port}`,method:'POST'})));
  assert.equal((await monitor.preview(config('http',{target:`http://127.0.0.1:${port}`,method:'POST',allowMutation:true,body:'{}',jsonPath:'method',jsonEquals:'"POST"'}))).status,'up');
});
test('network access rejects private targets unless explicitly allowlisted',async t=>{
  let connected=false;const port=await listen(t,tcpServer(socket=>{connected=true;socket.end();}));
  const monitor=createMonitorService({storage:createMemoryStorage()});
  assert.equal((await monitor.preview(config('tcp',{target:'127.0.0.1',port}))).status,'down');assert.equal(connected,false);
});
test('TCP probes match a response and time out with closed sockets',async t=>{
  const port=await listen(t,tcpServer(socket=>{socket.on('error',()=>{});socket.on('data',()=>socket.write('PONG'));}));const monitor=service();
  assert.equal((await monitor.preview(config('tcp',{target:'127.0.0.1',port,send:'PING',contains:'PONG'}))).status,'up');
  const result=await monitor.preview(config('tcp',{target:'127.0.0.1',port,contains:'never'}));assert.equal(result.status,'down');assert.ok(result.latencyMs<2000);
});
test('TLS validates trust, hostname and certificate expiry',async t=>{
  const cert=await readFile(new URL('./fixtures/localhost-cert.pem',import.meta.url),'utf8');const key=await readFile(new URL('./fixtures/localhost-key.pem',import.meta.url),'utf8');
  const server=tlsServer({cert,key},socket=>socket.on('error',()=>{}));server.on('tlsClientError',()=>{});const port=await listen(t,server);
  assert.equal((await service({tlsCa:cert}).preview(config('tls',{target:'localhost',port,minDays:1}))).status,'up');
  assert.equal((await service({tlsCa:cert}).preview(config('tls',{target:'localhost',port,minDays:3650}))).status,'down');
  assert.equal((await service().preview(config('tls',{target:'localhost',port}))).status,'down');
});
test('HTTP/2 performs an actual stream and content assertion',async t=>{
  const server=http2Server();server.on('stream',stream=>{stream.respond({':status':200});stream.end('{"healthy":true}');});const port=await listen(t,server);
  assert.equal((await service().preview(config('http2',{target:`http://127.0.0.1:${port}`,jsonPath:'healthy',jsonEquals:'true'}))).status,'up');
});
test('WebSocket checks handshake and actual reply',async t=>{
  const server=httpServer();const ws=new WebSocketServer({server});ws.on('connection',socket=>socket.on('message',data=>socket.send(data)));const port=await listen(t,server);t.after(()=>ws.close());
  assert.equal((await service().preview(config('websocket',{target:`ws://localhost:${port}/`,send:'ping',contains:'ping'}))).status,'up');
});
test('UDP checks a connected peer reply instead of claiming a successful send is healthy',async t=>{
  const server=createSocket('udp4');server.on('message',(message,remote)=>server.send('pong',remote.port,remote.address));await new Promise(resolve=>server.bind(0,'127.0.0.1',resolve));t.after(()=>server.close());
  assert.equal((await service().preview(config('udp',{target:'127.0.0.1',port:server.address().port,send:'ping',contains:'pong'}))).status,'up');
  await assert.rejects(service().preview(config('udp',{target:'127.0.0.1',port:server.address().port})));
});
for(const [type,banner] of Object.entries({smtp:'220 ready\r\n',imap:'* OK ready\r\n',pop3:'+OK ready\r\n',ftp:'220 ready\r\n',ssh:'SSH-2.0-TestServer\r\n'}))test(`${type} validates the protocol greeting`,async t=>{
  const port=await listen(t,tcpServer(socket=>{socket.on('error',()=>{});socket.write(banner);}));assert.equal((await service().preview(config(type,{target:'127.0.0.1',port}))).status,'up');
});
test('Redis verifies PONG and MQTT verifies CONNACK return code',async t=>{
  const redis=await listen(t,tcpServer(socket=>{socket.on('error',()=>{});socket.on('data',data=>{assert.ok(data.toString().includes('PING'));socket.write('+PONG\r\n');});}));
  const mqtt=await listen(t,tcpServer(socket=>{socket.on('error',()=>{});socket.on('data',data=>{assert.equal(data[0],16);socket.write(Buffer.from([32,2,0,0]));});}));
  const monitor=service();assert.equal((await monitor.preview(config('redis',{target:'127.0.0.1',port:redis}))).status,'up');assert.equal((await monitor.preview(config('mqtt',{target:'127.0.0.1',port:mqtt}))).status,'up');
});
test('DNS uses the chosen record type and checks expected content',async t=>{
  t.mock.method(Resolver.prototype,'resolve',async(host,type)=>{assert.equal(host,'example.com');assert.equal(type,'MX');return [{exchange:'mail.example.com',priority:10}];});
  assert.equal((await service().preview(config('dns',{target:'example.com',recordType:'MX',contains:'mail.example.com'}))).status,'up');
});
test('file, disk and system probes require host capabilities and report numeric metrics',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'monitor-files-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'fresh.txt');await writeFile(file,'test');
  await assert.rejects(service().preview(config('file',{target:file})));
  const monitor=service({fileRoots:[dir],allowSystemProbes:true});
  assert.equal((await monitor.preview(config('file',{target:file,maxAgeSeconds:60}))).status,'up');await utimes(file,new Date(0),new Date(0));assert.equal((await monitor.preview(config('file',{target:file,maxAgeSeconds:60}))).status,'down');
  assert.equal((await monitor.preview(config('disk',{target:dir,minFreePercent:0}))).status,'up');
  const result=await monitor.preview(config('system',{maxCpuPercent:100,maxMemoryPercent:100}));assert.equal(result.status,'up');assert.equal(typeof result.metrics.processRssBytes,'number');
});
test('heartbeat records only a hash, rejects wrong tokens and changes health after a valid beat',async()=>{
  const monitor=service();const token='test-heartbeat-token-very-long-1234';const saved=await monitor.create(config('heartbeat',{token,maxAgeSeconds:10}));
  assert.equal(saved.result.status,'down');assert.equal(await monitor.heartbeat(saved.id,'wrong'),false);assert.equal(await monitor.heartbeat(saved.id,token),true);
  assert.equal((await monitor.list())[0].result.status,'up');assert.ok(!JSON.stringify(await monitor.logs()).includes(token));assert.ok(!JSON.stringify(await monitor.list()).includes(token));
});
test('custom probes receive an abort signal and keep configuration out of public output',async()=>{
  const monitor=service({customProbes:{database:{title:'Database',async check(config,{signal}){assert.ok(signal instanceof AbortSignal);return {ok:config.token==='secret-test',metrics:{queryMs:2}};}}}});
  const saved=await monitor.create(config('custom',{adapter:'database',config:{token:'secret-test'}}));assert.equal(saved.result.status,'up');assert.ok(!JSON.stringify(await monitor.list()).includes('secret-test'));assert.ok(!JSON.stringify(await monitor.logs()).includes('secret-test'));
});
