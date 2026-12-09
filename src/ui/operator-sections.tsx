import { Activity, BookOpen, Layers3, LayoutDashboard, PlusCircle, Radio, ScrollText, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useI18n } from './i18n';
import { appPath } from './paths';
import type { MonitorView } from '../types';

const views = [
  ['overview','نمای شیفت',LayoutDashboard],
  ['monitors','پایش‌های ثبت‌شده',Layers3],
  ['live-console','جریان زندهٔ پایش',Radio],
  ['create-monitor','ثبت دستی پایش',PlusCircle],
  ['swagger-workbench','ساخت از Swagger',BookOpen],
] as const;
type View = typeof views[number][0];
function viewFromUrl(): View {
  return views.find(([key]) => '#' + key === window.location.hash)?.[0] ?? 'overview';
}
export function useOperatorView() {
  const [view,setView] = useState<View>(viewFromUrl);
  useEffect(() => {
    const onNavigate = () => { setView(viewFromUrl()); document.querySelector('.monitor-app')?.scrollTo(0,0); window.scrollTo(0,0); };
    window.addEventListener('hashchange',onNavigate);
    return () => window.removeEventListener('hashchange',onNavigate);
  },[]);
  return view;
}
export function OperatorNav({view}:{view:View}) {
  const {t} = useI18n();
  return <nav className="operator-nav" aria-label={t('فضای کاری')}><strong>{t('فضای کاری')}</strong>
    {views.map(([key,label,Icon]) => <a key={key} href={'#'+key} aria-current={view === key ? 'page' : undefined}><Icon size={17}/>{t(label)}</a>)}
    <a href={appPath('/logs')}><ScrollText size={17}/>{t('لاگ‌ها')}</a>
    <a href={appPath('/status')}><Activity size={17}/>{t('وضعیت عمومی')}</a>
  </nav>;
}
export function IncidentQueue({monitors,synced,onInspect}:{monitors:MonitorView[];synced:boolean;onInspect:(id:string)=>void}) {
  const {t,number,formatTime} = useI18n();
  const down = monitors.filter(m=>m.enabled && m.result?.status==='down').sort((a,b)=>String(b.result?.checkedAt).localeCompare(String(a.result?.checkedAt)));
  return <section className="incident-queue"><header><h2><TriangleAlert size={18}/>{t('نیازمند بررسی')}</h2><span>{number(down.length)}</span></header>
    {down.slice(0,6).map(m=><button key={m.id} onClick={()=>onInspect(m.id)}><strong>{m.name}</strong><code>{m.probeType ?? 'HTTP'}</code><time>{formatTime(m.result?.checkedAt ?? null)}</time></button>)}
    {!down.length && <p>{t(!synced?'منتظر اتصال':!monitors.length?'هنوز پایشی ذخیره نشده است':'هیچ پایش فعالی نتیجهٔ ناموفق ندارد.')}</p>}
    <a href="#monitors">{t('پایش‌های ثبت‌شده')} ←</a></section>;
}
