import { randomUUID } from 'node:crypto';
import { actorContext, monitorContext } from './context.js';
import { mutateStore, readMonitorData } from './store.js';
import type { LogQuery, MonitorLog } from '../types.js';

export async function appendLog(input: Omit<MonitorLog, 'id' | 'at' | 'actor'> & { actor?: string }) {
  const entry: MonitorLog = { ...input, id: randomUUID(), at: new Date().toISOString(), actor: input.actor ?? actorContext.getStore() ?? 'system' };
  const options = monitorContext.getStore();
  const limit = Math.max(100, Math.min(100_000, options?.maxLogs ?? 2000));
  const since = Date.now() - Math.max(1, options?.logRetentionDays ?? 7) * 86400000;
  await mutateStore(store => { store.logs = [entry, ...(store.logs ?? [])].filter(row => Date.parse(row.at) >= since).slice(0, limit); });
  return entry;
}
export async function readLogs(query: LogQuery = {}) {
  const limit = Math.max(1, Math.min(1000, Number(query.limit) || 100));
  const since = Date.now() - Math.max(1, monitorContext.getStore()?.logRetentionDays ?? 7) * 86400000;
  const rows = ((await readMonitorData()).logs ?? []).filter(row => Date.parse(row.at) >= since &&
    (!query.monitorId || row.monitorId === query.monitorId) && (!query.level || row.level === query.level) &&
    (!query.event || row.event === query.event) && (!query.before || `${row.at}:${row.id}` < query.before) &&
    (!query.search || `${row.monitorName} ${row.event} ${row.result?.message ?? ''}`.toLowerCase().includes(query.search.toLowerCase())))
    .sort((a,b) => `${b.at}:${b.id}`.localeCompare(`${a.at}:${a.id}`));
  const items = rows.slice(0,limit);
  const last = items.at(-1);
  return { items, nextCursor: rows.length > limit && last ? `${last.at}:${last.id}` : null };
}
