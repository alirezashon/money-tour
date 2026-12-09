import type { MonitorView } from '../types';
import type { useI18n } from './i18n';

export function probeCriterion(monitor: MonitorView, t: ReturnType<typeof useI18n>['t'], number: (n: number) => string) {
  const criteria = monitor.probeCriteria;
  const type = monitor.probeType ?? 'http';
  const conditions: string[] = [];
  switch (type) {
    case 'http':
    case 'http2':
      conditions.push(t('پاسخ HTTP مطابق {status}', { status: monitor.expectedStatus }));
      break;
    case 'dns':
      conditions.push(t('حداقل یک رکورد {type}', { type: criteria?.recordType ?? 'A' }));
      break;
    case 'tls':
      conditions.push(t('گواهی معتبر با حداقل {days} روز اعتبار', { days: number(criteria?.minDays ?? 14) }));
      break;
    case 'heartbeat':
      conditions.push(t('آخرین ضربان حداکثر {age} ثانیه پیش', { age: number(criteria?.maxAgeSeconds ?? 300) }));
      break;
    case 'file':
      conditions.push(criteria?.maxAgeSeconds ? t('آخرین تغییر فایل حداکثر {age} ثانیه پیش', { age: number(criteria.maxAgeSeconds) }) : t('فایل موجود باشد'));
      break;
    case 'disk':
      conditions.push(t('حداقل {free}٪ فضای آزاد', { free: number(criteria?.minFreePercent ?? 10) }));
      break;
    case 'system':
      conditions.push(t('مصرف پردازنده حداکثر {cpu}٪ و حافظه حداکثر {memory}٪', { cpu: number(criteria?.maxCpuPercent ?? 95), memory: number(criteria?.maxMemoryPercent ?? 90) }));
      break;
    case 'ping': conditions.push(t('پاسخ ICMP دریافت شود')); break;
    case 'mqtt': conditions.push(t('کارگزار اتصال MQTT را بپذیرد')); break;
    case 'redis': conditions.push(t('پاسخ PONG دریافت شود')); break;
    case 'custom': conditions.push(t('تأیید سلامت توسط افزونه')); break;
    case 'smtp': case 'pop3': case 'imap': case 'ftp': case 'ssh':
      if (!criteria?.matchesContent) conditions.push(t('پیام آغازین سرویس دریافت شود'));
      break;
    case 'tcp': case 'websocket': conditions.push(t('اتصال برقرار شود')); break;
    case 'udp': break;
  }
  if (type === 'udp' || (criteria?.matchesContent && ['http', 'http2', 'dns', 'tcp', 'websocket', 'smtp', 'pop3', 'imap', 'ftp', 'ssh'].includes(type))) {
    conditions.push(t('محتوای پاسخ مطابق شرط تنظیم‌شده'));
  }
  if (criteria?.maxLatencyMs) conditions.push(t('زمان پاسخ حداکثر {ms} میلی‌ثانیه', { ms: number(criteria.maxLatencyMs) }));
  return conditions.join(' · ');
}
