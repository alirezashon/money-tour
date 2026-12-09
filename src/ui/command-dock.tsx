import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Activity, ChevronUp, ListChecks, Pause, Play, ScrollText, ScanLine, Trash2, X } from 'lucide-react';
import { useI18n } from './i18n';
import { appPath } from './paths';
import { useRuntime } from './runtime';

const Context=createContext<{host:HTMLElement|null;setHost:(host:HTMLElement|null)=>void;busy:boolean;setBusy:(busy:boolean)=>void}>({host:null,setHost:()=>{},busy:false,setBusy:()=>{}});
export function CommandProvider({children}:{children:ReactNode}){const [host,setHost]=useState<HTMLElement|null>(null);const[busy,setBusy]=useState(false);return <Context.Provider value={{host,setHost,busy,setBusy}}>{children}</Context.Provider>;}
export function DockActions({active,busy=false,children}:{active:boolean;busy?:boolean;children:ReactNode}){
  const context=useContext(Context);const setBusy=context.setBusy;
  useEffect(()=>{if(active)setBusy(busy);return()=>{if(active)setBusy(false);};},[active,busy,setBusy]);
  if(!active)return null;return context.host?createPortal(<div className="dock-editor">{children}</div>,context.host):null;
}
export function CommandDock({count,total,busy,onAction,onClear}:{count:number;total:number;busy:boolean;onAction:(action:'run'|'pause'|'resume'|'delete')=>void;onClear:()=>void}){
  const {t,number,dir}=useI18n();const {canRun,canManage}=useRuntime();const context=useContext(Context);const [open,setOpen]=useState(false);const root=useRef<HTMLElement>(null);const toggle=useRef<HTMLButtonElement>(null);const panel=useRef<HTMLElement>(null);const id=useId();
  useEffect(()=>{if(!open)return;panel.current?.querySelector('button')?.focus();const dismiss=(event:PointerEvent)=>{if(event.target instanceof Node&&!root.current?.contains(event.target))setOpen(false);};const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);toggle.current?.focus();}};document.addEventListener('pointerdown',dismiss);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',escape);};},[open]);
  useEffect(() => {
    const dock = root.current;
    const workspace = dock?.closest<HTMLElement>('.monitor-app');
    if (!dock || !workspace) return;
    const resize = () => workspace.style.setProperty('--command-dock-height', dock.offsetHeight + 'px');
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(dock);
    return () => { observer.disconnect(); workspace.style.removeProperty('--command-dock-height'); };
  }, []);
  const working=busy||context.busy;
  return <aside ref={root} dir={dir} className="monitor-command-dock" aria-label={t('مرکز کنترل پایش')}>
    <section ref={panel} id={id} className="dock-panel" hidden={!open} aria-label={t('عملیات پایش')}><header><strong><ListChecks size={17}/>{t('عملیات پایش')}</strong><button onClick={()=>{setOpen(false);toggle.current?.focus();}} aria-label={t('بستن عملیات')}><X size={17}/></button></header>
      <p>{count?t('عملیات روی {count} پایش انتخاب‌شده',{count:number(count)}):t('عملیات روی همهٔ {count} پایش',{count:number(total)})}</p>
      <div className="dock-action-grid"><button disabled={!total||working||!canRun} onClick={()=>onAction('run')}><ScanLine/>{t('بررسی اکنون')}</button><button disabled={!total||working||!canManage} onClick={()=>onAction('pause')}><Pause/>{t('توقف')}</button><button disabled={!total||working||!canManage} onClick={()=>onAction('resume')}><Play/>{t('فعال‌سازی')}</button><a href={appPath('/logs')}><ScrollText/>{t('مشاهدهٔ لاگ‌ها')}</a><button disabled={!count||working} onClick={onClear}><X/>{t('لغو انتخاب')}</button><button className="danger" disabled={!count||working||!canManage} onClick={()=>onAction('delete')}><Trash2/>{t('حذف انتخاب‌شده‌ها')}</button></div>
    </section>
    <div className="dock-bar"><span className="dock-emblem" data-busy={working}><Activity size={24}/><i/></span><div className="dock-primary"><div ref={context.setHost}/><div className="dock-idle"><strong>{t('مرکز کنترل پایش')}</strong><small role="status">{working?t('در حال بررسی…'):count?t('{count} انتخاب‌شده',{count:number(count)}):t('همهٔ سرویس‌ها در دسترس شما')}</small></div></div><button className="dock-toggle" aria-label={t('عملیات')} ref={toggle} aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}><ListChecks size={17}/><span>{t('عملیات')}</span><ChevronUp size={13}/></button></div>
  </aside>;
}
