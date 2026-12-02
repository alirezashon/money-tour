import { useState } from 'react';
import { Activity, Check, Copy, Plus, Radio } from 'lucide-react';
import type { MonitorResult, MonitorView, ProbeType } from '../types';
import { useI18n } from './i18n';
import { useRuntime } from './runtime';
import { DockActions } from './command-dock';
import { appPath } from './paths';

export function ManualMonitor({active,onCreated}:{active:boolean;onCreated:(monitor:MonitorView)=>void}){
  const {t,message,number}=useI18n();const {config,canRun,canManage}=useRuntime();
  const [type,setType]=useState<ProbeType>('http');const [fields,setFields]=useState<Record<string,string>>({name:'',target:'https://example.com',intervalSeconds:'60',timeoutSeconds:'10',expectedStatus:'2xx',method:'GET'});
  const [secure,setSecure]=useState(false);const[mutation,setMutation]=useState(false);const [headers,setHeaders]=useState('{}');const[custom,setCustom]=useState('{}');const [busy,setBusy]=useState(false);const[error,setError]=useState('');const[result,setResult]=useState<{key:string;result:MonitorResult}|null>(null);const [created,setCreated]=useState<MonitorView|null>(null);
  const update=(name:string,value:string)=>{setFields(current=>({...current,[name]:value}));setResult(null);setCreated(null);};
  const key=JSON.stringify({type,fields,secure,mutation,headers,custom});const previewed=result?.key===key;
  const http=type==='http'||type==='http2';const network=['tcp','tls','udp','smtp','imap','pop3','ftp','ssh','redis','mqtt'].includes(type);
  const field=(name:string,label:string,placeholder='',inputType='text')=><label className="manual-field" key={name}><span>{t(label)}</span><input value={fields[name]??''} onChange={event=>update(name,event.target.value)} placeholder={placeholder} type={inputType} dir={['name'].includes(name)?'auto':'ltr'} autoComplete={inputType==='password'?'new-password':'off'} /></label>;
  async function submit(save:boolean){setError('');setBusy(true);try{
    const probe:Record<string,unknown>={type,secure,allowMutation:mutation};
    for(const name of ['target','method','body','contains','jsonPath','jsonEquals','recordType','send','username','password','adapter','token'])if(fields[name])probe[name]=fields[name];
    for(const name of ['port','minDays','maxAgeSeconds','minFreePercent','maxMemoryPercent','maxCpuPercent','maxLatencyMs'])if(fields[name])probe[name]=Number(fields[name]);
    if(type==='custom')probe.config=JSON.parse(custom);
    const input={name:fields.name,intervalSeconds:Number(fields.intervalSeconds),timeoutSeconds:Number(fields.timeoutSeconds),expectedStatus:fields.expectedStatus,headers:JSON.parse(headers),webhookUrl:fields.webhookUrl,webhookSecret:fields.webhookSecret,probe};
    const response=await fetch(appPath(save?'/api/monitor':'/api/monitor/preview'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)});const data=await response.json();if(!response.ok)throw new Error(data.error?.message||'عملیات انجام نشد.');
    if(save){onCreated(data.data);setCreated(data.data);setResult(null);}else setResult({key,result:data.data.result});
  }catch(caught){setError(caught instanceof SyntaxError?'قالب JSON معتبر نیست.':caught instanceof Error?caught.message:'عملیات انجام نشد.');}finally{setBusy(false);}}
  const clear=()=>{setResult(null);setCreated(null);setFields({name:'',target:'',intervalSeconds:'60',timeoutSeconds:'10',expectedStatus:'2xx',method:'GET'});setHeaders('{}');setCustom('{}');};
  return <section id="manual-builder" className="manual-panel" hidden={!active}>
    <header><div className="eyebrow"><Radio size={16}/>{t('بدون نیاز به مستندات API')}</div><h2>{t('ثبت دستی پایش')}</h2><p>{t('مقصد، نوع ارتباط و شرط سلامت را تعریف کنید.')}</p></header>
    <div className="protocol-picker" role="group" aria-label={t('نوع پایش')}>{config?.capabilities.probeTypes.map(item=><button key={item} aria-pressed={type===item} onClick={()=>{setType(item);setResult(null);setCreated(null);setFields(current=>({...current,target:'',port:'',send:'',contains:'',adapter:config.capabilities.customProbes[0]?.id??''}));}}>{item.toUpperCase()}</button>)}</div>
    <div className="manual-grid">{field('name','نام پایش')}
      {!['system','heartbeat','custom'].includes(type)&&field('target',type==='file'||type==='disk'?'مسیر فایل یا پوشه':http||type==='websocket'?'نشانی سرویس':'نام میزبان',http?'https://example.com/health':type==='websocket'?'wss://example.com/socket':'')}
      {network&&field('port','درگاه','', 'number')}
      {http&&<label className="manual-field"><span>{t('روش درخواست')}</span><select value={fields.method} onChange={event=>update('method',event.target.value)}>{['GET','HEAD','OPTIONS','POST','PUT','PATCH','DELETE'].map(item=><option key={item}>{item}</option>)}</select></label>}
      {type==='dns'&&<label className="manual-field"><span>{t('نوع رکورد DNS')}</span><select value={fields.recordType??'A'} onChange={event=>update('recordType',event.target.value)}>{['A','AAAA','MX','TXT','CNAME','NS','SRV','SOA','CAA','PTR'].map(item=><option key={item}>{item}</option>)}</select></label>}
      {type==='custom'&&<label className="manual-field"><span>{t('افزونهٔ میزبان')}</span><select value={fields.adapter??config?.capabilities.customProbes[0]?.id} onChange={event=>update('adapter',event.target.value)}>{config?.capabilities.customProbes.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
      {field('intervalSeconds','بازه (ثانیه)','','number')}{field('timeoutSeconds','مهلت (ثانیه)','','number')}
      {http&&field('expectedStatus','پاسخ مورد انتظار','2xx')}
      {type==='tls'&&field('minDays','حداقل روز تا انقضای گواهی','14','number')}
      {['file','heartbeat'].includes(type)&&field('maxAgeSeconds','حداکثر عمر یا فاصله (ثانیه)',type==='heartbeat'?'300':'3600','number')}
      {type==='disk'&&field('minFreePercent','حداقل درصد فضای آزاد','10','number')}
      {type==='system'&&<>{field('maxCpuPercent','حداکثر مصرف CPU (%)','95','number')}{field('maxMemoryPercent','حداکثر مصرف حافظه (%)','90','number')}</>}
      {field('maxLatencyMs','حداکثر زمان پاسخ (ms)','0','number')}
      {['tcp','udp','websocket'].includes(type)&&field('send','پیام ارسالی')}
      {(http||['tcp','udp','websocket','dns'].includes(type))&&field('contains','عبارت مورد انتظار در پاسخ')}
      {http&&<>{field('jsonPath','مسیر فیلد JSON','status')}{field('jsonEquals','مقدار مورد انتظار JSON','"ok"')}</>}
      {['redis','mqtt'].includes(type)&&<>{field('username','نام کاربری')}{field('password','رمز عبور','','password')}</>}
      {type==='heartbeat'&&<div>{field('token','کلید اختصاصی ضربان','','password')}<button className="quiet-action" onClick={()=>update('token',crypto.randomUUID()+crypto.randomUUID())}>{t('ساخت کلید تصادفی')}</button><button className="quiet-action" onClick={()=>navigator.clipboard.writeText(fields.token??'')} disabled={!fields.token}>{t('کپی کلید')}</button></div>}
    </div>
    {network&&!['tls','udp','ssh'].includes(type)&&<label className="manual-check"><input type="checkbox" checked={secure} onChange={event=>{setSecure(event.target.checked);setResult(null);}}/>{t('اتصال TLS مستقیم')}</label>}
    {http&&!['GET','HEAD','OPTIONS'].includes(fields.method)&&<label className="manual-check"><input type="checkbox" checked={mutation} onChange={event=>{setMutation(event.target.checked);setResult(null);}}/>{t('این درخواست برای اجرای دوره‌ای طراحی شده است؛ اجرای آن را فعال می‌کنم.')}</label>}
    {http&&!['GET','HEAD'].includes(fields.method)&&<label className="manual-field"><span>{t('بدنهٔ درخواست')}</span><textarea dir="ltr" rows={3} value={fields.body??''} onChange={event=>update('body',event.target.value)}/></label>}
    {(http||type==='websocket')&&<details><summary>{t('احراز هویت و سرآیندها')}</summary><label className="manual-field"><span>{t('سرآیندها به قالب JSON')}</span><textarea dir="ltr" rows={3} value={headers} onChange={event=>{setHeaders(event.target.value);setResult(null);}}/></label></details>}
    {type==='custom'&&<label className="manual-field"><span>{t('تنظیمات افزونه به قالب JSON')}</span><textarea dir="ltr" rows={4} value={custom} onChange={event=>{setCustom(event.target.value);setResult(null);}}/></label>}
    <details><summary>{t('وب‌هوک شکست و بازیابی')}</summary><div className="manual-grid">{field('webhookUrl','نشانی وب‌هوک','https://example.com/hooks/monitor')}{field('webhookSecret','کلید امضای وب‌هوک','','password')}</div></details>
    {error&&<p role="alert" className="suite-error">{message(error)}</p>}
    {previewed&&<div className={`suite-result ${result.result.status}`}><Activity size={17}/><span>{message(result.result.message)}</span><bdi>{number(result.result.latencyMs??0)} ms</bdi></div>}
    {created&&<div role="status" className="suite-result up"><Check size={17}/>{t('پایش ذخیره شد و بررسی نخست اجرا شد.')}{type==='heartbeat'&&<code dir="ltr">{location.origin}{appPath(`/api/monitor/${created.id}/heartbeat`)}</code>}</div>}
    <DockActions active={active} busy={busy}><div className="dock-editor-copy"><strong>{t('ثبت دستی پایش')}</strong><small>{created?t('ذخیره‌شده'):previewed?t('آمادهٔ ذخیره'):t('ابتدا پیش‌نمایش همین تنظیمات را اجرا کنید.')}</small></div><div className="dock-buttons"><button disabled={busy||!canRun} onClick={()=>void submit(false)}><Activity size={15}/>{t('اجرای پیش‌نمایش')}</button><button className="primary-action" disabled={busy||!canManage||(!previewed&&type!=='heartbeat')} onClick={()=>void submit(true)}><Plus size={15}/>{t('ذخیره و شروع')}</button><button disabled={busy} onClick={clear}>{t('انصراف')}</button></div></DockActions>
  </section>;
}
