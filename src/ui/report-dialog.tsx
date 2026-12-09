import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Check, ChevronDown, Download, FileText, ListFilter, Search, X } from 'lucide-react';
import type { LogReportFilter } from '../types';
import { useI18n } from './i18n';
import { appPath } from './paths';

type Choice = { id: string; name: string };
type Status = NonNullable<LogReportFilter['statuses']>[number];
const states: Record<Status, string> = { up: 'سالم', down: 'خطا', unknown: 'در انتظار', none: 'بدون نتیجهٔ بررسی' };

function boundary(date: string, end: boolean) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const local = new Date(date + 'T00:00:00');
  if (end) local.setDate(local.getDate() + 1);
  return local.toISOString();
}
function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

export function ReportDialog({ initialMonitorId, initialLevel, initialSearch, monitors }: {
  initialMonitorId: string; initialLevel: string; initialSearch: string; monitors: Choice[];
}) {
  const { t, number } = useI18n();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [ids, setIds] = useState<string[]>(initialMonitorId ? [initialMonitorId] : []);
  const [level, setLevel] = useState(initialLevel);
  const [search, setSearch] = useState(initialSearch);
  const [nameSearch, setNameSearch] = useState('');
  const [choices, setChoices] = useState<Choice[]>(monitors);
  const [preview, setPreview] = useState<{ filter: string; count: number } | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const downloadRequest = useRef<AbortController | null>(null);
  const from = boundary(start, false), until = boundary(end, true);
  const invalid = Boolean((start && !from) || (end && !until) || (start && end && start > end));
  const filter = JSON.stringify({ from, until, monitorIds: ids, statuses, level, search });
  const count = preview?.filter === filter ? preview.count : null;
  const selected = choices.filter(item => ids.includes(item.id));
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useEffect(() => {
    if (!open) return;
    const element = dialog.current!;
    element.showModal();
    return () => { element.close(); downloadRequest.current?.abort(); trigger.current?.focus({ preventScroll: true }); };
  }, [open]);

  useEffect(() => {
    if (!open || invalid) return;
    const controller = new AbortController();
    setError('');
    setPreview(null);
    const timer = setTimeout(async () => {
      try {
        const response = await requestReport(filter, 'preview', controller.signal);
        const { data } = await response.json();
        if (!controller.signal.aborted) { setChoices(data.monitors); setPreview({ filter, count: data.count }); }
      } catch {
        if (!controller.signal.aborted) setError('دریافت گزارش ممکن نشد.');
      }
    }, 180);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [open, filter, invalid, revision]);

  async function download(format: 'csv' | 'json') {
    const controller = new AbortController();
    downloadRequest.current = controller;
    setDownloading(true);
    setError('');
    try {
      const response = await requestReport(filter, format, controller.signal);
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = ['money-tour-report', start, end].filter(Boolean).join('_') + '.' + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      if (!controller.signal.aborted) setError('دریافت گزارش ممکن نشد.');
    } finally {
      if (downloadRequest.current === controller) { setDownloading(false); downloadRequest.current = null; }
    }
  }

  const matches = choices.filter(item => item.name.toLocaleLowerCase().includes(nameSearch.trim().toLocaleLowerCase()));
  return <>
    <button ref={trigger} className="report-trigger" onClick={() => setOpen(true)} aria-haspopup="dialog"><Download size={16}/>{t('خروجی گزارش')}</button>
    {open && createPortal(<dialog className="report-dialog" ref={dialog} aria-labelledby={heading} onCancel={event => { event.preventDefault(); setOpen(false); }}>
      <header className="report-header"><h2 id={heading}><FileText size={19}/>{t('تنظیم گزارش')}</h2><button className="report-close" onClick={() => setOpen(false)} aria-label={t('بستن گزارش')}><X size={18}/></button></header>
      <div className="report-body">
        <details className="report-group" open><summary><CalendarDays size={16}/>{t('بازهٔ تاریخ')}<ChevronDown size={15}/></summary>
          <div className="report-fields"><label>{t('از تاریخ')}<input type="date" value={start} max={end || undefined} onChange={e => setStart(e.target.value)}/></label>
          <label>{t('تا تاریخ')}<input type="date" value={end} min={start || undefined} onChange={e => setEnd(e.target.value)}/></label></div>
          <small>{t('روزها به وقت {zone} محاسبه می‌شوند.', { zone })}</small>
          {invalid && <p role="alert" className="suite-error">{t('تاریخ پایان باید هم‌زمان با تاریخ شروع یا بعد از آن باشد.')}</p>}
        </details>
        <fieldset className="report-status"><legend>{t('وضعیت نتیجه')}</legend>
          <div className="report-pills"><button type="button" aria-pressed={!statuses.length} onClick={() => setStatuses([])}>{t('همهٔ وضعیت‌ها')}</button>
          {(Object.keys(states) as Status[]).map(state => <button type="button" key={state} aria-pressed={statuses.includes(state)} onClick={() => setStatuses(values => toggle(values, state))}>{statuses.includes(state) && <Check size={13}/>} {t(states[state])}</button>)}</div>
        </fieldset>
        <details className="report-group" open><summary><ListFilter size={16}/>{t('انتخاب پایش‌ها')}<span>{ids.length ? number(ids.length) : t('همهٔ پایش‌ها')}</span><ChevronDown size={15}/></summary>
          {selected.length > 0 && <div className="report-pills selected-monitors">{selected.map(item => <button type="button" key={item.id} aria-label={t('حذف {name} از انتخاب‌ها', { name: item.name })} onClick={() => setIds(values => toggle(values, item.id))}><bdi>{item.name}</bdi><X size={12}/></button>)}<button type="button" onClick={() => setIds([])}>{t('انتخاب‌ها را پاک کن')}</button></div>}
          <label className="report-search"><Search size={15}/><input type="search" aria-label={t('جست‌وجوی پایش')} placeholder={t('جست‌وجوی پایش')} value={nameSearch} onChange={e => setNameSearch(e.target.value)}/></label>
          <div className="report-choices" role="group" aria-label={t('انتخاب پایش‌ها')}>{matches.map(item => <label key={item.id}><input type="checkbox" checked={ids.includes(item.id)} onChange={() => setIds(values => toggle(values, item.id))}/><bdi>{item.name}</bdi></label>)}
          {!matches.length && <small>{t('پایشی با این نام پیدا نشد.')}</small>}</div>
        </details>
        <details className="report-group" open={Boolean(initialLevel || initialSearch)}><summary>{t('جزئیات فیلتر')}<ChevronDown size={15}/></summary>
          <div className="report-fields"><label>{t('سطح لاگ')}<select value={level} onChange={e => setLevel(e.target.value)}>{Object.entries({'':'همهٔ سطح‌ها',info:'اطلاعات',warning:'هشدار',error:'خطا'}).map(([value,label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
          <label>{t('جست‌وجوی لاگ')}<input type="search" maxLength={500} value={search} onChange={e => setSearch(e.target.value)}/></label></div>
        </details>
      </div>
      <footer className="report-footer">
        <div role="status">{!invalid && (error ? <><span>{t(error)}</span> <button onClick={() => setRevision(x => x + 1)}>{t('تلاش دوباره')}</button></> : count === null ? t('محاسبهٔ تعداد رویدادها…') : t('{count} رویداد در گزارش', { count: number(count) }))}</div>
        <div className="report-downloads">{(['csv', 'json'] as const).map(format => <button key={format} disabled={downloading || invalid || !count} className={format === 'csv' ? 'primary-action' : 'quiet-action'} onClick={() => void download(format)}><Download size={15}/>{t('دانلود {format}', { format: format.toUpperCase() })}</button>)}</div>
      </footer>
    </dialog>, document.body)}
  </>;
}

async function requestReport(filter: string, format: 'preview' | 'csv' | 'json', signal: AbortSignal) {
  const response = await fetch(appPath('/api/logs/report'), {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal,
    body: JSON.stringify({ format, filter: JSON.parse(filter) }),
  });
  if (!response.ok) throw new Error('Report request failed');
  return response;
}
