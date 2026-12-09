import { randomUUID } from 'node:crypto';
import { actorContext, monitorContext } from './context.js';
import { mutateStore, readMonitorData } from './store.js';
import type { LogQuery, LogReportFilter, MonitorLog } from '../types.js';

export async function appendLog(input: Omit<MonitorLog, 'id' | 'at' | 'actor'> & { actor?: string }) {
  const entry: MonitorLog = { ...input, id: randomUUID(), at: new Date().toISOString(), actor: input.actor ?? actorContext.getStore() ?? 'system' };
  const options = monitorContext.getStore();
  const limit = Math.max(100, Math.min(100_000, options?.maxLogs ?? 2000));
  const since = Date.now() - Math.max(1, options?.logRetentionDays ?? 7) * 86400000;
  await mutateStore(store => { store.logs = [entry, ...(store.logs ?? [])].filter(row => Date.parse(row.at) >= since).slice(0, limit); });
  return entry;
}
function matchesText(row: MonitorLog, search: string) {
  return `${row.monitorName} ${row.event} ${row.result?.message ?? ''}`.toLowerCase().includes(search);
}
const newestFirst = (a: MonitorLog, b: MonitorLog) => `${b.at}:${b.id}`.localeCompare(`${a.at}:${a.id}`);
function retentionCutoff() { return Date.now() - (monitorContext.getStore()?.logRetentionDays ?? 7) * 86400000; }

export async function readLogReport(filter: LogReportFilter) {
  const data = await readMonitorData();
  const since = retentionCutoff();
  const choices = new Map(data.monitors.map(m => [m.id, m.name]));
  const ids = new Set(filter.monitorIds), statuses = new Set(filter.statuses);
  const search = filter.search?.toLowerCase();
  const items = (data.logs ?? []).filter(row => {
    if (Date.parse(row.at) < since) return false;
    if (!choices.has(row.monitorId)) choices.set(row.monitorId, row.monitorName);
    return (!filter.from || row.at >= filter.from) && (!filter.until || row.at < filter.until) &&
      (!ids.size || ids.has(row.monitorId)) && (!statuses.size || statuses.has(row.result?.status ?? 'none')) &&
      (!filter.level || row.level === filter.level) && (!search || matchesText(row, search));
  });
  return { items: items.sort(newestFirst), monitors: [...choices].map(([id, name]) => ({ id, name })) };
}

export async function readLogs(query: LogQuery = {}) {
  const limit = Math.max(1, Math.min(1000, Number(query.limit) || 100));
  const since = retentionCutoff();
  const rows = ((await readMonitorData()).logs ?? []).filter(row => Date.parse(row.at) >= since &&
    (!query.monitorId || row.monitorId === query.monitorId) && (!query.level || row.level === query.level) &&
    (!query.event || row.event === query.event) && (!query.before || `${row.at}:${row.id}` < query.before) &&
    (!query.search || matchesText(row, query.search.toLowerCase())))
    .sort(newestFirst);
  const items = rows.slice(0,limit);
  const last = items.at(-1);
  return { items, nextCursor: rows.length > limit && last ? `${last.at}:${last.id}` : null };
}
