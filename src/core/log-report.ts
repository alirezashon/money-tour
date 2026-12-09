import type { LogReportFilter, MonitorLog } from '../types.js';
import { MonitorValidationError } from './validation.js';

const statuses = ['up', 'down', 'unknown', 'none'];
const levels = ['info', 'warning', 'error'];
function invalid(): never { throw new MonitorValidationError('فیلتر گزارش معتبر نیست.'); }

export function parseReportFilter(value: unknown): LogReportFilter {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  const input = value as Record<string, unknown>;
  function list(key: string, allowed?: string[]): string[] {
    const values = input[key] ?? [];
    if (!Array.isArray(values) || !values.every(v => typeof v === 'string' && v.length > 0 && v.length <= 120 && (!allowed || allowed.includes(v)))) return invalid();
    return [...new Set(values)];
  }
  function date(key: string) {
    const v = input[key];
    if (v === undefined) return undefined;
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v) || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString() !== v) return invalid();
    return v;
  }
  const from = date('from'), until = date('until');
  if (from && until && from >= until) return invalid();
  if (input.level !== undefined && (typeof input.level !== 'string' || (input.level !== '' && !levels.includes(input.level)))) return invalid();
  if (input.search !== undefined && (typeof input.search !== 'string' || input.search.length > 500)) return invalid();
  return { from, until, monitorIds: list('monitorIds'), statuses: list('statuses', statuses) as LogReportFilter['statuses'],
    level: input.level as LogReportFilter['level'], search: input.search as string | undefined };
}

function csvCell(value: unknown) {
  const text = String(value ?? '');
  const safe = /^[\t\r\n]|^\s*[=+@\-]/u.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function* exportChunks(items: MonitorLog[], format: 'json' | 'csv') {
  let chunk = format === 'json' ? '[' : '\uFEFFtime,level,event,monitor,actor,status,latencyMs,monitorId,statusCode,message,metrics\r\n';
  for (const [i, row] of items.entries()) {
    chunk += format === 'json' ? (i ? ',\n' : '') + JSON.stringify(row) :
      [row.at, row.level, row.event, row.monitorName, row.actor, row.result?.status, row.result?.latencyMs, row.monitorId,
        row.result?.statusCode, row.result?.message, row.result?.metrics && JSON.stringify(row.result.metrics)].map(csvCell).join(',') + '\r\n';
    if (chunk.length >= 65536) { yield chunk; chunk = ''; }
  }
  yield chunk + (format === 'json' ? ']' : '');
}
