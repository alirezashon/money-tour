import type { MonitorView, NotificationPolicy } from '../types';
import { useI18n } from './i18n';

function localTime(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
function selection<T extends string>(choice: string, values: readonly T[]): T[] | undefined {
  if (!choice) return undefined;
  return values.filter(value => choice === 'both' || choice === value);
}
function selected(values?: readonly string[]) {
  if (!values) return '';
  return values.length === 2 ? 'both' : values[0] ?? 'none';
}
export function readNotificationSettings(form: FormData): NotificationPolicy {
  const get = (key: string) => String(form.get(key) ?? '');
  return {
    owner: get('owner'), category: (get('category') || undefined) as NotificationPolicy['category'],
    failures: get('failures') ? Number(get('failures')) : undefined,
    maintenanceUntil: get('until') ? new Date(get('until')).toISOString() : undefined,
    channels: selection(get('channels'), ['host', 'webhook']),
    events: selection(get('events'), ['failure', 'recovery']),
  };
}
export function NotificationSettings({ monitor }: { monitor: MonitorView }) {
  const { t, formatTime } = useI18n();
  const policy = monitor.notificationPolicy ?? {};
  const select = (name: string, label: string, value: string, choices: string[][]) =>
    <label className="manual-field"><span>{t(label)}</span><select name={name} defaultValue={value}>
      <option value="">{t('پیش‌فرض میزبان')}</option>
      {choices.map(([key, text]) => <option key={key} value={key}>{t(text)}</option>)}
    </select></label>;
  return <fieldset className="notice-settings"><legend>{t('تنظیمات اعلان')}</legend>
    <div className="manual-grid">
      <label className="manual-field"><span>{t('دستهٔ اعلان')}</span><input name="category" list={'categories-'+monitor.id} placeholder={t('پیش‌فرض میزبان')} maxLength={48} pattern={'[a-z][a-z0-9\\-]{0,47}'} defaultValue={policy.category}/>
        <datalist id={'categories-'+monitor.id}>{[['application','برنامه'],['network','شبکه'],['infrastructure','زیرساخت'],['heartbeat','ضربان']].map(([key,label])=><option key={key} value={key}>{t(label)}</option>)}</datalist></label>
      {select('channels','مسیر تحویل',selected(policy.channels),[['both','هر دو کانال'],['host','کانال میزبان'],['webhook','وب‌هوک'],['none','خاموش']])}
      {select('events','رویدادها',selected(policy.events),[['both','خرابی و بازیابی'],['failure','فقط خرابی'],['recovery','فقط بازیابی'],['none','خاموش']])}
      <label className="manual-field"><span>{t('خطاهای پیاپی تا اعلان')}</span><input type="number" min="1" max="20" name="failures" placeholder={t('پیش‌فرض میزبان')} defaultValue={policy.failures}/></label>
      <label className="manual-field"><span>{t('مسئول رسیدگی')}</span><input name="owner" maxLength={100} defaultValue={policy.owner}/></label>
      <label className="manual-field"><span>{t('سکوت تا زمان محلی')}</span><input type="datetime-local" name="until" defaultValue={localTime(policy.maintenanceUntil)}/></label>
    </div>
    {monitor.incident && <p>{t('شروع رخداد')} · {formatTime(monitor.incident.openedAt)} · {monitor.incident.acknowledgedBy ||
      <label><input type="checkbox" name="acknowledgeIncident" value={monitor.incident.id}/> {t('رسیدگی را به عهده می‌گیرم')}</label>}</p>}
  </fieldset>;
}
