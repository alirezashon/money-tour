import { useRuntime } from './runtime';
import { useI18n } from "./i18n";
import { Activity, ArrowDownLeft, ArrowUpLeft, Check, CirclePause, Clock3, Radio, ScanLine, ShieldCheck, Terminal, Timer, Waypoints, Zap } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { MonitorActivity, MonitorView } from '../types';
import type { LiveConnection } from './use-live-monitors';

type LiveProps = {
  monitors: MonitorView[];
  activities: MonitorActivity[];
  activeChecks: MonitorActivity[];
  connection: LiveConnection;
  lastSync: number | null;
  now: number;
};
const connectionLabels = { live: 'اتصال زنده برقرار است', connecting: 'در حال اتصال', reconnecting: 'در حال اتصال مجدد' };

export function MonitorOverview({ monitors, activeChecks, connection, now }: LiveProps) {
  const { t, number, time } = useI18n();
  const up = monitors.filter(item => item.result?.status === 'up').length;
  const down = monitors.filter(item => item.result?.status === 'down').length;
  const enabled = monitors.filter(item => item.enabled).length;
  const latencies = monitors.flatMap(item => item.result?.latencyMs == null ? [] : [item.result.latencyMs]);
  const average = latencies.length ? Math.round(latencies.reduce((sum, value) => sum + value, 0) / latencies.length) : null;
  return <header className="command-center">
    <div className="command-copy">
      <div className="eyebrow"><span className="mini-cross" /> {t("مرکز فرماندهی سرویس‌ها")}<span className="technical-label" dir="ltr">SYSTEM OVERVIEW / 01</span></div>
      <h1>{t("همه‌چیز،")}{' '}<span>{t("زیر نظر شما.")}</span></h1>
      <p>{t("نبض سرویس‌ها را زنده دنبال کنید؛ از اولین درخواست تا آخرین پاسخ.")}</p>
      <div className="command-status">
        <span className={`connection-pill ${connection}`} role="status"><span className="signal-dot" />{t(connectionLabels[connection])}</span>
        <span className="command-clock"><Clock3 size={13} /><time dir="ltr">{time(now)}</time><span>{t("زمان محلی")}</span></span>
      </div>
      <div className="command-actions"><a className="primary-action" href="#create-monitor"><Zap size={15} /> {t("ساخت پایش جدید")}<ArrowDownLeft size={15} /></a><a className="quiet-action" href="#live-console">{t("مشاهدهٔ جریان زنده")}<ArrowDownLeft size={14} /></a></div>
    </div>
    <div className="radar-scene" aria-label={t("{count} بررسی در حال اجرا", { count: number(activeChecks.length) })} data-running={activeChecks.length > 0}>
      <div className="radar-grid" aria-hidden="true" /><div className="radar-ring ring-outer" aria-hidden="true" /><div className="radar-ring ring-middle" aria-hidden="true" /><div className="radar-ring ring-inner" aria-hidden="true" /><div className="radar-sweep" aria-hidden="true" />
      <div className="radar-core"><ScanLine size={26} /><strong>{number(activeChecks.length)}</strong><span>{activeChecks.length ? t("در حال بررسی") : t("آمادهٔ بررسی")}</span></div>
      {monitors.slice(0, 6).map((monitor, index) => <span key={monitor.id} className={`radar-node ${monitor.enabled ? monitor.result?.status ?? 'unknown' : 'paused'}`} style={{ '--node-angle': `${index * 60 - 25}deg` } as CSSProperties} title={`${monitor.name} · ${monitor.result?.statusCode ?? '—'}`} />)}
      <span className="radar-caption technical-label" dir="ltr"><span className="signal-dot" /> API SIGNAL RADAR</span>
      <span className="radar-coordinate coordinate-a" dir="ltr">{String(monitors.length).padStart(2, '0')} NODES</span><span className="radar-coordinate coordinate-b" dir="ltr">MULTI-PROTOCOL</span>
    </div>
    <div className="metrics-grid">
      <Summary label={t("پایش‌های فعال")} value={number(enabled)} hint={t("از {count} پایش ثبت‌شده", { count: number(monitors.length) })} icon={<Waypoints size={18} />} tone="violet" />
      <Summary label={t("سرویس‌های سالم")} value={number(up)} hint={t("آخرین پاسخ مطابق انتظار")} icon={<ShieldCheck size={18} />} tone="green" />
      <Summary label={t("نیازمند بررسی")} value={number(down)} hint={down ? t("پاسخ خارج از انتظار") : t("خطایی ثبت نشده است")} icon={<Activity size={18} />} tone="rose" />
      <Summary label={t("میانگین زمان پاسخ")} value={average === null ? '—' : number(average)} unit={average === null ? '' : 'ms'} hint={t("بر اساس آخرین نتایج سرویس‌ها")} icon={<Timer size={18} />} tone="cyan" />
    </div>
  </header>;
}
function Summary({ label, value, hint, icon, tone, unit }: { label: string; value: string; hint: string; icon: React.ReactNode; tone: string; unit?: string }) {
  return <div className={`summary-card tone-${tone}`}><span className="summary-icon">{icon}</span><span className="summary-label">{label}</span><div className="summary-value">{value}<small>{unit}</small></div><span className="summary-hint">{hint}</span><span className="summary-corner" aria-hidden="true" /></div>;
}

export function LiveConsole({ monitors, activities, activeChecks, connection, lastSync, now, onRunAll, runningAll }: LiveProps & { onRunAll: () => void; runningAll: boolean }) {
  const { t, number, time } = useI18n();
  const { canRun } = useRuntime();
  const events = activities.filter(item => item.kind === 'check.completed');
  const saved: MonitorActivity[] = monitors.flatMap(monitor => monitor.result ? [{ id: `${monitor.id}-${monitor.result.checkedAt}`, kind: 'check.completed' as const, origin: 'configuration' as const, at: monitor.result.checkedAt, monitor: { id: monitor.id, name: monitor.name, method: monitor.operation.method, path: monitor.operation.path }, result: monitor.result }] : []);
  const results = events.length ? events : saved.sort((a, b) => b.at.localeCompare(a.at));
  const chart = results.slice(0, 30).reverse();
  const maxLatency = Math.max(1, ...chart.map(item => item.result?.latencyMs ?? 0));
  const latest = results[0];
  return <section className="live-console" id="live-console" aria-labelledby="live-title">
    <div className="console-heading"><div><div className="eyebrow technical-label" dir="ltr">REAL-TIME OPERATIONS</div><h2 id="live-title"><Radio size={18} /> {t("جریان زندهٔ پایش")}</h2></div><div className="console-tools"><span className={`live-tag ${connection === 'live' ? 'connected' : ''}`}><span className="signal-dot" />{connection === 'live' ? 'LIVE' : 'CONNECTING'}</span><button className="quiet-action" onClick={onRunAll} disabled={!monitors.length || runningAll || !canRun}><ScanLine size={15} className={runningAll ? 'animate-spin' : ''} />{runningAll ? t("در حال بررسی…") : t("بررسی همه")}</button></div></div>
    <div className="console-body">
      <div className="signal-panel"><div className="signal-panel-top"><span>{t("زمان پاسخ درخواست‌ها")}</span><span className="technical-label" dir="ltr">LATENCY / ms</span></div>
        <div className="signal-readout"><strong>{latest?.result?.latencyMs == null ? '—' : number(latest.result.latencyMs)}<small>ms</small></strong><span className={activeChecks.length ? 'is-checking' : ''}><span className="signal-dot" />{activeChecks.length ? t("{count} درخواست در حال اجرا", { count: number(activeChecks.length) }) : t("آخرین پاسخ دریافتی")}</span></div>
        <div className="latency-chart" role="img" aria-label={t("{count} نتیجهٔ واقعی بررسی، به ترتیب زمان", { count: number(chart.length) })}>
          <span className="chart-gridline line-top" /><span className="chart-gridline line-middle" /><span className="chart-gridline line-bottom" />
          {chart.length ? chart.map(item => <i key={item.id} className={`latency-bar ${item.result?.status}`} style={{ '--bar-height': `${Math.max(7, ((item.result?.latencyMs ?? 0) / maxLatency) * 100)}%` } as CSSProperties} title={`${item.monitor.name} · ${item.result?.latencyMs ?? '—'} ms · HTTP ${item.result?.statusCode ?? '—'}`} />) : <span className="chart-empty">{t("با اولین بررسی، نمودار زنده می‌شود.")}</span>}
        </div><div className="chart-caption"><span>{events.length ? t("نتایج همین نشست سرور") : t("آخرین نتایج ذخیره‌شده")}</span><span>{lastSync ? t("همگام‌سازی {count} ثانیه پیش", { count: number(Math.max(0, Math.floor((now - lastSync) / 1000))) }) : t("منتظر اتصال")}</span></div>
      </div>
      <div className="event-panel"><div className="event-heading"><span><Terminal size={14} /> {t("آخرین رویدادها")}</span><span className="technical-label" dir="ltr">{number(results.length)} CHECKS</span></div>
        <div className="event-list" role="log" aria-label={t("نتایج زندهٔ بررسی‌ها")} aria-live="polite" aria-relevant="additions">
          {activeChecks.map(item => <div className="event-row running" key={item.runId}><span className="event-icon"><span className="checking-spinner" /></span><span className="event-content"><strong>{item.monitor.name}</strong><small dir="ltr">{item.monitor.method} {item.monitor.path}</small></span><span className="event-outcome">{t("در حال بررسی")}</span></div>)}
          {results.slice(0, 4).map(item => <div className={`event-row ${item.result?.status}`} key={item.id}><span className="event-icon">{item.result?.status === 'up' ? <Check size={13} /> : <Activity size={13} />}</span><span className="event-content"><strong>{item.monitor.name}</strong><small><time dir="ltr">{time(item.at)}</time> · {{ manual: t("دستی"), scheduled: t("خودکار"), preview: t("آزمایشی"), configuration: t("ذخیره‌شده") }[item.origin]}</small></span><span className="event-outcome" dir="ltr">{item.result?.statusCode ? `HTTP ${item.result.statusCode}` : item.result?.status === 'up' ? 'PASS' : 'FAIL'}<small>{item.result?.latencyMs == null ? '—' : `${item.result.latencyMs} ms`}</small></span></div>)}
          {!results.length && !activeChecks.length && <div className="event-empty"><Activity size={24} /><strong>{t("آمادهٔ دریافت اولین سیگنال")}</strong><span>{t("یک پایش بسازید یا «بررسی همه» را بزنید.")}</span></div>}
        </div>
      </div>
    </div>
    <div className={`console-footer ${connection}`}><span><span className="signal-dot" />{t(connectionLabels[connection])}</span><span><CirclePause size={12} /> {t("پایش‌های زمان‌بندی‌شده")}</span><span className="technical-label" dir="ltr">STREAM / {connection === 'live' ? 'CONNECTED' : 'RECONNECTING'}</span></div>
  </section>;
}

export function MonitorCountdown({ monitor, now, running }: { monitor: MonitorView; now: number; running: boolean }) {
  const { t, number } = useI18n();
  const remaining = Math.max(0, Math.ceil((Date.parse(monitor.nextRunAt) - now) / 1000));
  const progress = monitor.enabled ? Math.min(1, Math.max(0, 1 - remaining / monitor.intervalSeconds)) : 0;
  return <div className={`monitor-countdown ${running ? 'running' : ''}`}><div><span><span className="signal-dot" />{running ? t("در حال بررسی زنده") : monitor.enabled ? remaining ? t("بررسی بعدی") : t("در صف زمان‌بند") : t("پایش متوقف است")}</span><strong>{running ? '•••' : monitor.enabled && remaining ? t("{count} ثانیه", { count: number(remaining) }) : '—'}</strong></div><span className="countdown-track" aria-hidden="true"><i style={{ transform: `scaleX(${running ? 1 : progress})` }} /></span></div>;
}
