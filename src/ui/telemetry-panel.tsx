import { useQuery } from '@tanstack/react-query';
import { useI18n } from './i18n';
import { appPath } from './paths';
import type { summarizeTelemetry } from '../core/telemetry';

type Report = ReturnType<typeof summarizeTelemetry>;
export function TelemetryPanel() {
  const { language, number } = useI18n();
  const fa = language === 'fa', ar = language === 'ar';
  const label = (en: string, faText: string, arText: string) => fa ? faText : ar ? arText : en;
  const query = useQuery({ queryKey: ['telemetry'], refetchInterval: 30000, queryFn: async (): Promise<Report> => {
    const response = await fetch(appPath('/api/telemetry'));
    if (!response.ok) throw new Error('telemetry');
    return (await response.json()).data;
  } });
  const percent = (value: number | null) => value === null ? '—' : number(Math.round(value * 100) / 100) + '%';
  return <section className="telemetry-panel">
    <header><span className="overline">SERVICE OBJECTIVES</span><h1>{label('Service objectives', 'هدف‌های سطح سرویس', 'أهداف مستوى الخدمة')}</h1>
      <p>{label('Availability, latency and error budgets from retained scheduled checks. This measures check samples; gaps in monitoring are not counted as uptime.', 'دسترس‌پذیری، تأخیر و بودجهٔ خطا بر اساس نمونه‌های زمان‌بندی‌شدهٔ موجود در لاگ. فاصله‌های بدون پایش، زمان سالم محسوب نمی‌شوند.', 'التوافر وزمن الاستجابة وميزانية الأخطاء من الفحوصات المجدولة المحفوظة. فترات غياب القياس لا تُحسب وقت تشغيل.')}</p>
      <a href={appPath('/metrics')}>Prometheus ↗</a></header>
    {query.isPending && <p role="status">{label('Loading…', 'در حال دریافت…', 'جار التحميل…')}</p>}
    {query.isError && <p role="alert">{label('Could not load objectives.', 'دریافت هدف‌ها ممکن نشد.', 'تعذر تحميل الأهداف.')} <button onClick={() => void query.refetch()}>{label('Retry', 'تلاش دوباره', 'إعادة المحاولة')}</button></p>}
    {query.data && <><p>{label('Rolling window', 'بازهٔ متحرک', 'نافذة متحركة')}: {number(query.data.objectives.windowHours)} {label('hours', 'ساعت', 'ساعة')} · {label('Latency threshold', 'آستانهٔ تأخیر', 'حد زمن الاستجابة')}: {number(query.data.objectives.latencyMs)} ms</p>
      {!query.data.monitors.length && <p>{label('Create a monitor to start collecting scheduled check samples.', 'برای جمع‌آوری نمونه‌های زمان‌بندی‌شده یک پایش بسازید.', 'أنشئ مراقباً لجمع عينات الفحص المجدول.')}</p>}
      <div className="telemetry-grid">{query.data.monitors.map(monitor => <article key={monitor.id}>
        <header><h2>{monitor.name}</h2><code>{monitor.protocol}</code></header>
        <dl><dt>{label('Availability', 'دسترس‌پذیری', 'التوافر')}</dt><dd>{percent(monitor.availability.achievedPercent)} <small>/ {percent(monitor.availability.targetPercent)}</small></dd>
          <dt>{label('Latency objective', 'هدف تأخیر', 'هدف زمن الاستجابة')}</dt><dd>{percent(monitor.latency.achievedPercent)} <small>/ {percent(monitor.latency.targetPercent)}</small></dd>
          <dt>{label('Error budget remaining', 'بودجهٔ خطای باقی‌مانده', 'ميزانية الأخطاء المتبقية')}</dt><dd data-exhausted={(monitor.availability.remainingBudgetPercent ?? 100) < 0}>{percent(monitor.availability.remainingBudgetPercent)}</dd>
          <dt>{label('Burn rate · 5m / 1h', 'سرعت مصرف · ۵ دقیقه / ۱ ساعت', 'معدل الاستهلاك · ٥ دقائق / ساعة')}</dt><dd>{monitor.burnRate5m === null ? '—' : number(Math.round(monitor.burnRate5m * 100) / 100)}× / {monitor.burnRate1h === null ? '—' : number(Math.round(monitor.burnRate1h * 100) / 100)}×</dd></dl>
        <footer>{number(monitor.availability.total)} {label('scheduled samples', 'نمونهٔ زمان‌بندی‌شده', 'عينة مجدولة')} · {number(monitor.availability.bad)} {label('failed', 'ناموفق', 'فاشلة')}</footer>
        {!monitor.availability.total && <p>{label('Waiting for scheduled checks. No availability is assumed.', 'منتظر بررسی زمان‌بندی‌شده؛ هنوز دسترس‌پذیری محاسبه نشده است.', 'بانتظار الفحوصات المجدولة؛ لم يُفترض توافر الخدمة.')}</p>}
      </article>)}</div></>}
  </section>;
}
