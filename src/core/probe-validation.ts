import { createHash } from 'node:crypto';
import { PROBE_TYPES, type ProbeConfiguration, type MonitorConfiguration } from '../types.js';
import { MonitorValidationError, headerMap } from './validation.js';
import { validatePublicHttpUrl } from './guard.js';
import { hostname, allowedFile } from './network.js';
import { monitorContext } from './context.js';

const ports: Record<string,number> = { tcp:80,tls:443,smtp:25,imap:143,pop3:110,ftp:21,ssh:22,redis:6379,mqtt:1883 };
const securePorts: Record<string,number> = {smtp:465,imap:993,pop3:995,redis:6380,mqtt:8883};
const str = (value: unknown, max=2000) => { if (value == null) return ''; if (typeof value !== 'string' || value.length>max || value.includes('\0')) throw new MonitorValidationError('تنظیمات پایش معتبر نیست.'); return value; };
const num = (value: unknown, fallback:number, min:number, max:number) => { const n=Number(value??fallback); if(!Number.isFinite(n)||n<min||n>max)throw new MonitorValidationError('تنظیمات پایش معتبر نیست.');return n; };
export async function validateProbeMonitor(input: Record<string,unknown>): Promise<MonitorConfiguration> {
  const raw = input.probe as Record<string,unknown>;
  if (!raw || typeof raw !== 'object' || !PROBE_TYPES.includes(raw.type as never)) throw new MonitorValidationError('نوع پایش پشتیبانی نمی‌شود.');
  const type = raw.type as ProbeConfiguration['type'];
  const probe: ProbeConfiguration = { type };
  const name = str(input.name,120).trim();
  if(!name)throw new MonitorValidationError('نام پایش لازم است.');
  const timeoutSeconds = num(input.timeoutSeconds,10,1,120);
  const intervalSeconds = num(input.intervalSeconds,60,10,86400);
  const expectedStatus = str(input.expectedStatus,3)||'2xx';
  if(!/^[1-5](?:\d\d|xx)$/.test(expectedStatus))throw new MonitorValidationError('وضعیت مورد انتظار باید مانند ۲۰۰ یا ۲xx باشد.');
  let path = type as string;
  let serverUrl = '';
  if(['http','http2','websocket'].includes(type)) {
    let url: URL;
    try { url=new URL(str(raw.target)); } catch {throw new MonitorValidationError('نشانی معتبر نیست.');}
    if(!((type==='websocket'?['ws:','wss:']:['http:','https:']).includes(url.protocol))||url.username||url.password||url.hash)throw new MonitorValidationError('نشانی معتبر نیست.');
    hostname(url.hostname);
    probe.target=url.href; path=url.pathname; serverUrl=url.origin;
    probe.method=str(raw.method,10).toUpperCase()||'GET';
    if(!['GET','HEAD','OPTIONS','POST','PUT','PATCH','DELETE'].includes(probe.method))throw new MonitorValidationError('روش درخواست مجاز نیست.');
    probe.allowMutation=raw.allowMutation===true;
    if(!['GET','HEAD','OPTIONS'].includes(probe.method)&&!probe.allowMutation)throw new MonitorValidationError('اجرای دوره‌ای این روش باید صریحاً فعال شود.');
    probe.body=str(raw.body,64000);
    if(['GET','HEAD'].includes(probe.method)&&probe.body)throw new MonitorValidationError('این روش نباید بدنهٔ درخواست داشته باشد.');
    probe.jsonPath=str(raw.jsonPath,250); probe.jsonEquals=str(raw.jsonEquals,2000);
  } else if(['file','disk'].includes(type)) {
    probe.target=str(raw.target); await allowedFile(probe.target).catch(()=>{throw new MonitorValidationError('مسیر فایل در فهرست مجاز نیست.');});
    probe.maxAgeSeconds=num(raw.maxAgeSeconds,3600,0,31536000); probe.minFreePercent=num(raw.minFreePercent,10,0,100);
  } else if(type==='system') {
    if(!monitorContext.getStore()?.allowSystemProbes)throw new MonitorValidationError('پایش سیستم در تنظیمات میزبان فعال نیست.');
    probe.maxMemoryPercent=num(raw.maxMemoryPercent,90,0,100); probe.maxCpuPercent=num(raw.maxCpuPercent,95,0,100);
  } else if(type==='heartbeat') {
    const token=str(raw.token,512);
    if(token.length<24)throw new MonitorValidationError('کلید ضربان باید دست‌کم ۲۴ نویسه باشد.');
    probe.tokenHash=createHash('sha256').update(token).digest('hex'); probe.maxAgeSeconds=num(raw.maxAgeSeconds,300,10,86400*30);
  } else if(type==='custom') {
    probe.adapter=str(raw.adapter,100);
    if(!monitorContext.getStore()?.customProbes?.[probe.adapter])throw new MonitorValidationError('افزونهٔ پایش ثبت نشده است.');
    if(raw.config && (typeof raw.config!=='object'||Array.isArray(raw.config)||JSON.stringify(raw.config).length>16000))throw new MonitorValidationError('تنظیمات پایش معتبر نیست.');
    probe.config=structuredClone(raw.config??{}) as Record<string,unknown>;
    path=probe.adapter;
  } else {
    try { probe.target=hostname(str(raw.target)); } catch {throw new MonitorValidationError('نام میزبان معتبر نیست.');}
    probe.secure=raw.secure===true||type==='tls';
    if(type==='ping'&&!monitorContext.getStore()?.allowPing)throw new MonitorValidationError('پایش Ping در تنظیمات میزبان فعال نیست.');
    if(!['dns','ping'].includes(type)) {probe.port=num(raw.port,(probe.secure?securePorts[type]:undefined)??ports[type]??7,1,65535);if(!Number.isInteger(probe.port))throw new MonitorValidationError('درگاه معتبر نیست.');}
    path=probe.target+(probe.port?':'+probe.port:'');
    if(type==='dns') { probe.recordType=str(raw.recordType,10)||'A'; if(!['A','AAAA','CNAME','MX','TXT','NS','SRV','SOA','CAA','PTR'].includes(probe.recordType))throw new MonitorValidationError('نوع رکورد DNS معتبر نیست.'); }
    probe.username=str(raw.username,200); probe.password=str(raw.password,2000);
  }
  probe.send=str(raw.send,4096); probe.contains=str(raw.contains,2000);
  if(type==='udp'&&(!probe.send||!probe.contains))throw new MonitorValidationError('برای UDP پیام و پاسخ مورد انتظار لازم است.');
  probe.minDays=num(raw.minDays,14,0,3650); probe.maxLatencyMs=num(raw.maxLatencyMs,0,0,120000);
  const webhookUrl=str(input.webhookUrl); if(webhookUrl)await validatePublicHttpUrl(webhookUrl);
  return { name,sourceUrl:'',serverUrl,operation:{method: ['http','http2'].includes(type)?probe.method!:type.toUpperCase(),path,summary:name,operationId:'manual',tags:[type],description:'',parameters:[],responses:[],requiresAuth:false},
    headers:headerMap(input.headers),pathParameters:{},queryParameters:{},intervalSeconds,timeoutSeconds,expectedStatus,webhookUrl,webhookSecret:str(input.webhookSecret,500),webhookEvents:['failure','recovery'],enabled:input.enabled!==false,probe };
}
