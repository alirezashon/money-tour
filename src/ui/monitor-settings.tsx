import { useState } from 'react';
import type { MonitorView } from '../types';
import { appPath } from './paths';
import { useI18n } from './i18n';

export function MonitorSettings({monitor,onSaved}:{monitor:MonitorView;onSaved:(monitor:MonitorView)=>void}){
  const {t,message}=useI18n();const[error,setError]=useState('');const[busy,setBusy]=useState(false);
  return <details className="monitor-settings"><summary>{t('ویرایش تنظیمات')}</summary><form key={monitor.id} onSubmit={async event=>{event.preventDefault();const form=event.currentTarget;const values=Object.fromEntries(new FormData(form));setBusy(true);setError('');try{const response=await fetch(appPath('/api/monitor/'+monitor.id),{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify(values)});const data=await response.json();if(!response.ok)throw new Error(data.error?.message);onSaved(data.data);form.closest('details')?.removeAttribute('open');}catch(caught){setError(caught instanceof Error?caught.message:'عملیات انجام نشد.');}finally{setBusy(false);}}}>
    <label className="manual-field"><span>{t('نام پایش')}</span><input name="name" defaultValue={monitor.name} required maxLength={120}/></label>
    <div className="manual-grid"><label className="manual-field"><span>{t('بازه (ثانیه)')}</span><input name="intervalSeconds" type="number" min={10} max={86400} defaultValue={monitor.intervalSeconds} required/></label><label className="manual-field"><span>{t('مهلت (ثانیه)')}</span><input name="timeoutSeconds" type="number" min={1} max={120} defaultValue={monitor.timeoutSeconds} required/></label></div>
    {error&&<p role="alert">{message(error)}</p>}<button className="quiet-action" disabled={busy}>{t('ذخیرهٔ تنظیمات')}</button>
  </form></details>;
}
