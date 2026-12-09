import { Fragment, useEffect, useRef, useState } from 'react';
import { ReportDialog } from './report-dialog';
import { Radio, RefreshCw, Search, ScrollText } from 'lucide-react';
import type { MonitorLog, MonitorView } from '../types';
import { appPath } from './paths';
import { useI18n } from './i18n';
import { logEventTitles } from './log-event-titles';
import { useRuntime } from './runtime';

type LogPage = { items: MonitorLog[]; nextCursor: string | null };
const columns = ['زمان', 'سطح لاگ', 'رویداد', 'نام پایش', 'عامل', 'نتیجه'];

async function fetchLogs(params: URLSearchParams, signal?: AbortSignal): Promise<LogPage> {
  const response = await fetch(appPath('/api/logs?' + params), { signal });
  if (!response.ok) throw new Error('دریافت اطلاعات ممکن نشد.');
  return (await response.json()).data;
}

export function LogsPanel() {
  const { t, message, number, formatTime } = useI18n();
  const { config } = useRuntime();
  const [monitors, setMonitors] = useState<MonitorView[]>([]);
  const [level, setLevel] = useState('');
  const [monitorId, setMonitorId] = useState('');
  const [search, setSearch] = useState('');
  const [live, setLive] = useState(true);
  const [page, setPage] = useState<(LogPage & { query: string }) | null>(null);
  const [error, setError] = useState<{ query: string; text: string } | null>(null);
  const [paging, setPaging] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const generation = useRef(0);
  const liveRef = useRef(live);
  const query = new URLSearchParams({ level, monitorId, search, limit: '100' }).toString();
  const current = page?.query === query ? page : null;
  const errorText = error?.query === query ? error.text : '';
  const loading = !current && !errorText;

  useEffect(() => {
    const controller = new AbortController();
    fetch(appPath('/api/monitor'), { signal: controller.signal })
      .then(res => res.json()).then(result => { if (!controller.signal.aborted) setMonitors(result.data ?? []); }).catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    generation.current++;
    const controller = new AbortController();
    let fetching = false;
    setError(null);
    setPaging(false);
    setSelectedId(null);
    async function load() {
      if (fetching) return;
      fetching = true;
      const request = generation.current;
      try {
        const data = await fetchLogs(new URLSearchParams(query), controller.signal);
        if (!controller.signal.aborted && generation.current === request) {
          setPage({ ...data, query });
          setError(null);
        }
      } catch {
        if (!controller.signal.aborted && generation.current === request) setError({ query, text: 'دریافت اطلاعات ممکن نشد.' });
      } finally {
        fetching = false;
      }
    }
    const debounce = setTimeout(load, 200);
    const poll = setInterval(() => { if (liveRef.current) void load(); }, 3000);
    return () => { generation.current++; controller.abort(); clearTimeout(debounce); clearInterval(poll); };
  }, [query, revision]);

  function toggleLive(enabled: boolean) {
    liveRef.current = enabled;
    setLive(enabled);
    if (enabled) setRevision(value => value + 1);
  }

  async function more() {
    if (!current?.nextCursor || paging) return;
    const request = ++generation.current;
    toggleLive(false);
    setPaging(true);
    const params = new URLSearchParams(query);
    params.set('before', current.nextCursor);
    try {
      const next = await fetchLogs(params);
      if (generation.current !== request) return;
      const seen = new Set(current.items.map(row => row.id));
      setPage({ query, nextCursor: next.nextCursor, items: [...current.items, ...next.items.filter(row => !seen.has(row.id))] });
      setError(null);
    } catch {
      if (generation.current === request) setError({ query, text: 'دریافت اطلاعات ممکن نشد.' });
    } finally {
      if (generation.current === request) setPaging(false);
    }
  }

  return <main className="logs-page">
    <header className="suite-heading">
      <div><div className="eyebrow"><ScrollText size={16}/>{t('تاریخچهٔ ماندگار')}</div><h1>{t('لاگ‌ها و ردگیری عملیات')}</h1><p>{t('بررسی‌ها، تغییر تنظیمات و عملیات را در یک خط زمانی دنبال کنید.')}</p></div>
      <label className="live-toggle"><input type="checkbox" checked={live} onChange={event => toggleLive(event.target.checked)}/><Radio size={15}/>{t('دنبال‌کردن زنده')}</label>
    </header>
    <div className="logs-toolbar">
      <label className="log-search"><Search size={16}/><input aria-label={t('جست‌وجوی لاگ')} placeholder={t('جست‌وجوی لاگ')} value={search} onChange={event => setSearch(event.target.value)}/></label>
      <select aria-label={t('سطح لاگ')} value={level} onChange={event => setLevel(event.target.value)}><option value="">{t('همهٔ سطح‌ها')}</option><option value="info">{t('اطلاعات')}</option><option value="warning">{t('هشدار')}</option><option value="error">{t('خطا')}</option></select>
      <select aria-label={t('فیلتر پایش')} value={monitorId} onChange={event => setMonitorId(event.target.value)}><option value="">{t('همهٔ پایش‌ها')}</option>{monitors.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select>
      <button onClick={() => setRevision(value => value + 1)} aria-label={t('تازه‌سازی')}><RefreshCw size={16}/></button>
      <ReportDialog key={query} initialMonitorId={monitorId} initialLevel={level} initialSearch={search} monitors={monitors}/>
    </div>
    <p className="logs-retention">{t('نگهداری تا {days} روز و {count} رویداد', { days: number(config?.capabilities.logRetentionDays ?? 7), count: number(config?.capabilities.maxLogs ?? 2000) })}. {t('با رسیدن به هر کدام از دو سقف، قدیمی‌ترین رویدادها حذف می‌شوند.')} {t(config?.capabilities.scheduledCheckLogs === 'completed' ? 'برای بررسی دوره‌ای فقط نتیجه ثبت می‌شود.' : 'بررسی‌های دوره‌ای با زمان شروع و پایان ثبت می‌شوند.')}</p>
    {errorText && <p role="alert" className="suite-error">{message(errorText)}</p>}
    <section className="logs-table-wrap" aria-busy={loading}>
      {current && current.items.length > 0 && <table className="logs-table"><thead><tr>{columns.map(label => <th scope="col" key={label}>{t(label)}</th>)}</tr></thead>
        <tbody>{current.items.map(row => {
          const status = row.result?.status;
          const expanded = selectedId === row.id;
          const title = Object.hasOwn(logEventTitles, row.event) ? logEventTitles[row.event] : undefined;
          return <Fragment key={row.id}><tr className={'level-' + row.level}>
            <td data-label={t('زمان')}><time dateTime={row.at}>{formatTime(row.at)}</time></td>
            <td data-label={t('سطح لاگ')}><span className="log-level">{t(row.level === 'error' ? 'خطا' : row.level === 'warning' ? 'هشدار' : 'اطلاعات')}</span></td>
            <td data-label={t('رویداد')}><button className="log-event-title" aria-expanded={expanded} onClick={() => setSelectedId(expanded ? null : row.id)}>{title ? t(title) : <bdi>{row.event}</bdi>}</button></td>
            <td data-label={t('نام پایش')}><bdi>{row.monitorName || '—'}</bdi></td><td data-label={t('عامل')}><bdi>{row.actor || '—'}</bdi></td>
            <td data-label={t('نتیجه')}><div>{status ? <span className={status}>{t(status === 'up' ? 'سالم' : status === 'down' ? 'خطا' : 'در انتظار')}</span> : '—'}{row.result?.latencyMs != null && <small><bdi>{number(row.result.latencyMs)} ms</bdi></small>}</div></td>
          </tr>{expanded && <tr className="log-detail-row"><td colSpan={6}><section className="log-details" aria-label={t('جزئیات رویداد')}>
            <strong>{t('جزئیات رویداد')}</strong><p>{message(row.result?.message ?? '')}</p><pre dir="ltr">{JSON.stringify(row, null, 2)}</pre>
          </section></td></tr>}</Fragment>;
        })}</tbody></table>}
      {loading && <div className="event-empty" role="status">{t('در حال دریافت رویدادها…')}</div>}
      {current?.items.length === 0 && !errorText && <div className="event-empty" role="status"><ScrollText size={24}/><strong>{t(level || monitorId || search ? 'رویدادی با این فیلتر پیدا نشد.' : 'هنوز رویدادی ثبت نشده است.')}</strong></div>}
    </section>
    {current?.nextCursor && <button className="quiet-action" disabled={paging} onClick={() => void more()}>{t('نمایش بیشتر')}</button>}
  </main>;
}
