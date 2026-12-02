import { connect as tcpConnect, isIP, type Socket } from 'node:net';
import { connect as tlsConnect, type TLSSocket } from 'node:tls';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { connect as http2Connect } from 'node:http2';
import { Resolver } from 'node:dns/promises';
import { createSocket } from 'node:dgram';
import { stat, statfs } from 'node:fs/promises';
import { cpus, freemem, totalmem, uptime } from 'node:os';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import WebSocket from 'ws';
import { allowedFile, resolveTarget } from './network.js';
import { monitorContext } from './context.js';
import type { MonitorResult, ProbeConfiguration, StoredMonitor } from '../types.js';

type Outcome = { ok: boolean; statusCode?: number; metrics?: Record<string,number> };
const matches = (expected:string, actual:number) => expected.endsWith('xx') ? Math.floor(actual/100)===Number(expected[0]) : actual===Number(expected);
const fail = () => new Error('Probe failed');
function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve,reject)=>{
    const abort=()=>reject(fail()); signal.addEventListener('abort',abort,{once:true});
    work.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
    if(signal.aborted)abort();
  });
}
function contentMatches(probe:ProbeConfiguration, body:string) {
  if(probe.contains&&!body.includes(probe.contains))return false;
  if(probe.jsonPath) {
    try {
      let value:unknown=JSON.parse(body);
      for(const key of probe.jsonPath.replace(/^\$\.?/,'').split('.').filter(Boolean)) {
        if(['__proto__','prototype','constructor'].includes(key)||!value||typeof value!=='object'||!Object.hasOwn(value,key))return false;
        value=(value as Record<string,unknown>)[key];
      }
      let expected:unknown; try {expected=JSON.parse(probe.jsonEquals??'');}catch{expected=probe.jsonEquals;}
      if(JSON.stringify(value)!==JSON.stringify(expected))return false;
    }catch{return false;}
  }
  return true;
}
async function httpProbe(monitor:StoredMonitor, signal:AbortSignal):Promise<Outcome> {
  const probe=monitor.probe!; const url=new URL(probe.target!); const target=await resolveTarget(url.hostname); signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const req=(url.protocol==='https:'?httpsRequest:httpRequest)({hostname:target.address,port:url.port||undefined,path:url.pathname+url.search,method:probe.method,headers:{...monitor.headers,host:url.host},ca:monitorContext.getStore()?.tlsCa,servername:isIP(target.host)?undefined:target.host,signal},res=>{
      const chunks:Buffer[]=[];let size=0;
      const finish=()=>resolve({ok:matches(monitor.expectedStatus,res.statusCode??0)&&contentMatches(probe,Buffer.concat(chunks).toString('utf8')),statusCode:res.statusCode});
      if(!probe.contains&&!probe.jsonPath){res.destroy();finish();return;}
      res.on('data',chunk=>{size+=chunk.length;if(size>1024*1024){res.destroy();reject(fail());}else chunks.push(chunk);});
      res.on('error',reject);res.on('end',finish);
    });req.on('error',reject);req.end(probe.body||undefined);
  });
}
async function socketFor(probe:ProbeConfiguration,signal:AbortSignal,alpn?:string[]):Promise<Socket|TLSSocket> {
  const target=await resolveTarget(probe.target!); signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const options={host:target.address,port:probe.port!,signal};
    const socket=probe.secure?tlsConnect({...options,ca:monitorContext.getStore()?.tlsCa,servername:isIP(target.host)?undefined:target.host,ALPNProtocols:alpn}):tcpConnect(options);
    socket.once('error',reject);socket.once(probe.secure?'secureConnect':'connect',()=>resolve(socket));
  });
}
async function http2Probe(monitor:StoredMonitor,signal:AbortSignal):Promise<Outcome> {
  const probe=monitor.probe!;const url=new URL(probe.target!);
  const socket=await socketFor({type:'tcp',target:url.hostname,port:Number(url.port)||(url.protocol==='https:'?443:80),secure:url.protocol==='https:'},signal,['h2']);
  return new Promise((resolve,reject)=>{
    const client=http2Connect(url.origin,{createConnection:()=>socket});let request:ReturnType<typeof client.request>|undefined;
    const finish=(error?:Error,result?:Outcome)=>{signal.removeEventListener('abort',abort);request?.close();client.destroy();socket.destroy();if(error)reject(error);else resolve(result!);};
    const abort=()=>finish(fail());signal.addEventListener('abort',abort,{once:true});client.on('error',()=>finish(fail()));
    client.on('connect',()=>{
      request=client.request({...Object.fromEntries(Object.entries(monitor.headers).map(([key,value])=>[key.toLowerCase(),value])),':path':url.pathname+url.search,':method':probe.method!});
      let statusCode=0,size=0;const chunks:Buffer[]=[];
      request.on('response',headers=>{statusCode=Number(headers[':status']);});
      request.on('data',chunk=>{size+=chunk.length;if(size>1024*1024)finish(fail());else chunks.push(chunk);});
      request.on('end',()=>finish(undefined,{ok:matches(monitor.expectedStatus,statusCode)&&contentMatches(probe,Buffer.concat(chunks).toString()),statusCode}));request.on('error',()=>finish(fail()));request.end(probe.body||undefined);
    });
  });
}
const resp=(parts:string[])=>`*${parts.length}\r\n`+parts.map(part=>`$${Buffer.byteLength(part)}\r\n${part}\r\n`).join('');
function mqttPacket(probe:ProbeConfiguration) {
  const field=(value:string)=>{const body=Buffer.from(value);const len=Buffer.alloc(2);len.writeUInt16BE(body.length);return Buffer.concat([len,body]);};
  const flags=2|(probe.username?128:0)|(probe.password?64:0);
  const body=Buffer.concat([Buffer.from([0,4,77,81,84,84,4,flags,0,30]),field('monitor-'+randomBytes(6).toString('hex')),...(probe.username?[field(probe.username)]:[]),...(probe.password?[field(probe.password)]:[])]);
  let length=body.length;const bytes:number[]=[];do{let digit=length%128;length=Math.floor(length/128);if(length)digit|=128;bytes.push(digit);}while(length);
  return Buffer.concat([Buffer.from([16,...bytes]),body]);
}
async function streamProbe(probe:ProbeConfiguration,signal:AbortSignal):Promise<Outcome> {
  const socket=await socketFor(probe,signal);
  if(probe.type==='tls'){
    try { const tls=socket as TLSSocket;const certificate=tls.getPeerCertificate();const days=(Date.parse(certificate.valid_to)-Date.now())/86400000;return {ok:tls.authorized&&days>=(probe.minDays??14),metrics:{certificateDaysRemaining:Math.floor(days)}}; }finally{socket.destroy();}
  }
  if(probe.type==='tcp'&&!probe.contains){socket.destroy();return {ok:true};}
  return new Promise((resolve,reject)=>{
    let buffer=Buffer.alloc(0);let settled=false;
    const done=(ok:boolean)=>{if(settled)return;settled=true;signal.removeEventListener('abort',abort);socket.destroy();resolve({ok});};
    const abort=()=>done(false);signal.addEventListener('abort',abort,{once:true});socket.on('error',()=>done(false));socket.on('end',()=>done(false));
    socket.on('data',chunk=>{
      buffer=Buffer.concat([buffer,chunk]);if(buffer.length>65536){done(false);return;}
      const text=buffer.toString();
      if(probe.type==='mqtt'){if(buffer.length>=4)done(buffer[0]===32&&buffer[1]===2&&buffer[3]===0);return;}
      if(probe.type==='redis'){if(text.includes('-'))done(false);else if(text.includes('+PONG\r\n'))done(true);return;}
      const banners:Record<string,string>={smtp:'220',ftp:'220',imap:'* OK',pop3:'+OK',ssh:'SSH-2.0-'};
      const expected=probe.contains||banners[probe.type];
      if(expected&&text.includes(expected))done(true);else if(probe.type!=='tcp'&&text.includes('\n'))done(false);
    });
    if(probe.type==='redis')socket.write((probe.password?resp(probe.username?['AUTH',probe.username,probe.password]:['AUTH',probe.password]):'')+resp(['PING']));
    else if(probe.type==='mqtt')socket.write(mqttPacket(probe));
    else if(probe.send)socket.write(probe.send);
  });
}
async function udpProbe(probe:ProbeConfiguration,signal:AbortSignal):Promise<Outcome> {
  const target=await resolveTarget(probe.target!);signal.throwIfAborted();
  return new Promise(resolve=>{
    const socket=createSocket(target.family===6?'udp6':'udp4');let finished=false;
    const done=(ok:boolean)=>{if(finished)return;finished=true;signal.removeEventListener('abort',abort);try{socket.close();}catch{}resolve({ok});};const abort=()=>done(false);
    signal.addEventListener('abort',abort,{once:true});socket.on('error',()=>done(false));socket.on('message',message=>done(message.toString().includes(probe.contains!)));
    socket.connect(probe.port!,target.address,()=>socket.send(probe.send!,error=>{if(error)done(false);}));
  });
}
async function websocketProbe(probe:ProbeConfiguration,signal:AbortSignal,headers:Record<string,string>):Promise<Outcome> {
  const url=new URL(probe.target!);const target=await resolveTarget(url.hostname);signal.throwIfAborted();
  return new Promise(resolve=>{
    // ws keeps the original Host/SNI while lookup pins the prevalidated address.
    const socket=new WebSocket(url,{headers,ca:monitorContext.getStore()?.tlsCa,followRedirects:false,maxPayload:65536,handshakeTimeout:10000,lookup:((_host:unknown,options:unknown,callback:Function)=>{if((options as {all?:boolean})?.all)callback(null,[{address:target.address,family:target.family}]);else callback(null,target.address,target.family);}) as never});
    let finished=false;const done=(ok:boolean)=>{if(finished)return;finished=true;signal.removeEventListener('abort',abort);socket.terminate();resolve({ok});};const abort=()=>done(false);
    signal.addEventListener('abort',abort,{once:true});socket.on('error',()=>done(false));socket.on('close',()=>done(false));socket.on('open',()=>{if(probe.send)socket.send(probe.send);if(!probe.contains)done(true);});socket.on('message',data=>{if(data.toString().includes(probe.contains??''))done(true);});
  });
}
function pause(ms:number,signal:AbortSignal){return new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);const abort=()=>{clearTimeout(timer);reject(fail());};signal.addEventListener('abort',abort,{once:true});});}
async function check(monitor:StoredMonitor,signal:AbortSignal):Promise<Outcome> {
  const probe=monitor.probe!;
  if(probe.type==='http')return httpProbe(monitor,signal);
  if(probe.type==='http2')return http2Probe(monitor,signal);
  if(probe.type==='websocket')return websocketProbe(probe,signal,monitor.headers);
  if(probe.type==='udp')return udpProbe(probe,signal);
  if(probe.type==='dns') {
    const resolver=new Resolver({timeout:monitor.timeoutSeconds*1000,tries:1});const abort=()=>resolver.cancel();signal.addEventListener('abort',abort,{once:true});
    try{const records=await resolver.resolve(probe.target!,probe.recordType as 'A');const text=JSON.stringify(records);return {ok:Boolean(records)&&(!Array.isArray(records)||records.length>0)&&(!probe.contains||text.includes(probe.contains)),metrics:{recordCount:Array.isArray(records)?records.length:1}};}finally{signal.removeEventListener('abort',abort);}
  }
  if(probe.type==='heartbeat'){const age=probe.lastBeatAt?(Date.now()-Date.parse(probe.lastBeatAt))/1000:Infinity;return {ok:age<=(probe.maxAgeSeconds??300),metrics:Number.isFinite(age)?{heartbeatAgeSeconds:Math.round(age)}:{}};}
  if(probe.type==='file'||probe.type==='disk'){
    const path=await allowedFile(probe.target!);signal.throwIfAborted();
    if(probe.type==='file'){const info=await stat(path);const age=Math.max(0,(Date.now()-info.mtimeMs)/1000);return {ok:info.isFile()&&(!(probe.maxAgeSeconds)||age<=probe.maxAgeSeconds),metrics:{ageSeconds:Math.round(age),sizeBytes:info.size}};}
    const info=await statfs(path);const free=Number(info.bavail)/Number(info.blocks)*100;return {ok:free>=(probe.minFreePercent??10),metrics:{freePercent:Math.round(free*100)/100,availableBytes:Number(info.bavail)*Number(info.bsize)}};
  }
  if(probe.type==='system'){
    if(!monitorContext.getStore()?.allowSystemProbes)throw fail();const before=cpus();const started=performance.now();await pause(150,signal);const after=cpus();let idle=0,total=0;
    after.forEach((cpu,index)=>{const prior=before[index]?.times;if(prior){idle+=cpu.times.idle-prior.idle;for(const key of Object.keys(cpu.times) as (keyof typeof prior)[])total+=cpu.times[key]-prior[key];}});
    const cpuPercent=total?100*(1-idle/total):0;const memoryPercent=(1-freemem()/totalmem())*100;
    return {ok:cpuPercent<=(probe.maxCpuPercent??95)&&memoryPercent<=(probe.maxMemoryPercent??90),metrics:{cpuPercent:Math.round(cpuPercent),memoryPercent:Math.round(memoryPercent),processRssBytes:process.memoryUsage().rss,eventLoopDelayMs:Math.max(0,Math.round(performance.now()-started-150)),uptimeSeconds:Math.round(uptime())}};
  }
  if(probe.type==='ping'){
    if(!monitorContext.getStore()?.allowPing)throw fail();const target=await resolveTarget(probe.target!);signal.throwIfAborted();
    const command=process.platform==='win32'?join(process.env.SystemRoot||'C:\\Windows','System32','PING.EXE'):'/bin/ping';
    const args=process.platform==='win32'?['-n','1','-w',String(monitor.timeoutSeconds*1000),target.address]:['-c','1',target.address];
    return new Promise(resolve=>execFile(command,args,{signal,timeout:monitor.timeoutSeconds*1000,windowsHide:true,maxBuffer:8192},error=>resolve({ok:!error})));
  }
  if(probe.type==='custom') {
    const adapter=monitorContext.getStore()?.customProbes?.[probe.adapter!];if(!adapter)throw fail();
    const result=await adapter.check(structuredClone(probe.config??{}),{signal});
    return {ok:result.ok===true,metrics:Object.fromEntries(Object.entries(result.metrics??{}).filter(([key,value])=>/^[A-Za-z][A-Za-z0-9_]{0,60}$/.test(key)&&Number.isFinite(value)).slice(0,20))};
  }
  return streamProbe(probe,signal);
}
export async function performProbe(monitor:StoredMonitor):Promise<MonitorResult> {
  const started=Date.now();const checkedAt=new Date(started).toISOString();const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),monitor.timeoutSeconds*1000);
  try {const result=await abortable(check(monitor,controller.signal),controller.signal);const latencyMs=Date.now()-started;const ok=result.ok&&(!monitor.probe?.maxLatencyMs||latencyMs<=monitor.probe.maxLatencyMs);return {status:ok?'up':'down',checkedAt,latencyMs,statusCode:result.statusCode??null,message:ok?'بررسی موفق بود.':'شرط سلامت پایش برقرار نیست.',metrics:result.metrics};}
  catch{return {status:'down',checkedAt,latencyMs:Date.now()-started,statusCode:null,message:'بررسی ناموفق بود؛ اتصال، مجوز یا مهلت را بررسی کنید.'};}
  finally{clearTimeout(timer);controller.abort();}
}
