import { monitorContext, actorContext, type MonitorOptions } from './core/context.js';
import { createHash, timingSafeEqual } from 'node:crypto';
import { loadOpenApiDocument } from './core/openapi.js';
import { validateMonitorConfiguration } from './core/validation.js';
import { previewMonitor, runStoredMonitor, runDueMonitors } from './core/executor.js';
import { createStoredMonitor, listStoredMonitors, updateStoredMonitor, removeStoredMonitor, toMonitorView, MonitorStoreError, acquireMonitorRunLock } from './core/store.js';
import { activityMonitor, createActivityHub } from './core/live.js';
import { validNotificationCategory, PROBE_TYPES, type LiveSnapshot, type LogQuery, type LogReportFilter } from './types.js';
import { parsePolicy } from './core/notification-policy.js';
import { parseReportFilter } from './core/log-report.js';
import { appendLog, readLogReport, readLogs } from './core/logs.js';
import { sloOptions, summarizeTelemetry, prometheusMetrics } from './core/telemetry.js';
export type { SloOptions } from './core/telemetry.js';

export type * from './types.js';
export type { MonitorOptions } from './core/context.js';
export { loadOpenApiDocument, parseOpenApiDocument, resolveOpenApiUrl, OpenApiError } from './core/openapi.js';
export { validateMonitorConfiguration, MonitorValidationError } from './core/validation.js';
export { buildCurlCommand } from './core/executor.js';
export { MonitorStoreError } from './core/store.js';
export { createMemoryStorage } from './storage.js';

export function createMonitorService(options: MonitorOptions = {}) {
  const objectives = sloOptions(options.slo);
  if(options.maxLogs!==undefined&&(!Number.isInteger(options.maxLogs)||options.maxLogs<100||options.maxLogs>100000))throw new Error('maxLogs must be between 100 and 100000.');
  if(options.logRetentionDays!==undefined&&(!Number.isFinite(options.logRetentionDays)||options.logRetentionDays<1||options.logRetentionDays>3650))throw new Error('logRetentionDays must be between 1 and 3650.');
  const scheduledCheckLogs = options.scheduledCheckLogs ?? 'all';
  if (scheduledCheckLogs !== 'all' && scheduledCheckLogs !== 'completed') throw new Error('scheduledCheckLogs must be all or completed.');
  const hub = createActivityHub();
  let logQueue = Promise.resolve();
  let logError = false;
  const categoryPolicies = Object.fromEntries(Object.entries(options.categoryPolicies ?? {}).map(([name, policy]) => {
    if (!validNotificationCategory(name)) throw new Error('Invalid notification category');
    return [name, parsePolicy(policy)];
  }));
  const config = { ...options, categoryPolicies, notificationDefaults: parsePolicy(options.notificationDefaults ?? {}), emitActivity: (activity: Parameters<typeof hub.emitActivity>[0]) => {
    hub.emitActivity(activity);
    if (activity.kind === 'check.completed' && options.onCheck) {
      try { void Promise.resolve(options.onCheck({ ...activity, id: activity.runId ?? '', at: new Date().toISOString() })).catch(() => undefined); } catch { /* Host telemetry cannot interrupt monitoring. */ }
    }
    if (scheduledCheckLogs === 'completed' && activity.origin === 'scheduled' && activity.kind === 'check.started') return;
    const actor = actorContext.getStore() ?? (activity.origin === 'scheduled' ? 'scheduler' : 'system');
    logQueue = logQueue.then(() => monitorContext.run(config, async () => {
      await appendLog({ event: activity.kind === 'monitor.changed' ? 'monitor.changed' : `${activity.kind}.${activity.origin}`, monitorId: activity.monitor.id, monitorName: activity.monitor.name, actor,
        level: activity.result?.status === 'down' ? 'error' : 'info', result: activity.result });
      logError = false;
    })).catch(() => { logError = true; });
  } };
  const run = <T>(work: () => T) => monitorContext.run(config, work);
  async function ensureLogsFlushed() {
    await logQueue;
    if (logError) throw new MonitorStoreError('ثبت لاگ ممکن نیست؛ فضای ذخیره‌سازی را بررسی کنید.');
  }
  const service = {
    loadSpec: (url: string) => run(() => loadOpenApiDocument(url)),
    asActor: <T>(actor: string, work: () => T) => actorContext.run(actor.slice(0,120), work),
    capabilities: () => ({ probeTypes: PROBE_TYPES.filter(type => !(['file','disk'].includes(type) && !options.fileRoots?.length) && !(type === 'system' && !options.allowSystemProbes) && !(type === 'ping' && !options.allowPing) && !(type === 'custom' && !Object.keys(options.customProbes??{}).length)), customProbes: Object.entries(options.customProbes??{}).map(([id,value])=>({id,title:value.title})), scheduledCheckLogs, maxLogs: options.maxLogs ?? 2000, logRetentionDays: options.logRetentionDays ?? 7 }),
    logReport: (filter: LogReportFilter = {}) => run(async () => { await ensureLogsFlushed(); return readLogReport(parseReportFilter(filter)); }),
    telemetry: () => run(async () => { await ensureLogsFlushed(); const report = await readLogReport({}); return summarizeTelemetry(report.items, (await listStoredMonitors()).map(toMonitorView), objectives); }),
    metrics: async () => prometheusMetrics(await service.telemetry()),
    logs: (query: LogQuery = {}) => run(async () => { await ensureLogsFlushed(); return readLogs(query); }),
    flush: () => logQueue,
    preview: (input: unknown) => run(async () => { const result=await previewMonitor(await validateMonitorConfiguration(input)); await logQueue; return result; }),
    list: () => run(async () => (await listStoredMonitors()).map(toMonitorView)),
    subscribe: hub.subscribe,
    liveSnapshot: (): Promise<LiveSnapshot> => run(async () => ({ monitors: (await listStoredMonitors()).map(toMonitorView), ...hub.snapshot(), serverTime: new Date().toISOString() })),
    create: (input: unknown) => run(async () => {
      const stored = await createStoredMonitor(await validateMonitorConfiguration(input));
      await appendLog({event:'monitor.created',level:'info',monitorId:stored.id,monitorName:stored.name});
      const result=await runStoredMonitor(stored.id, true); await logQueue; return toMonitorView(result ?? stored);
    }),
    run: (id: string) => run(async () => {
      const stored = await runStoredMonitor(id, true);
      await logQueue;
      return stored ? toMonitorView(stored) : null;
    }),
    setEnabled: (id: string, enabled: boolean) => run(async () => {
      const stored = await updateStoredMonitor(id, monitor => {
        monitor.enabled = enabled;
        if (enabled) monitor.nextRunAt = new Date().toISOString();
      });
      if (stored) { hub.emitActivity({ kind: 'monitor.changed', origin: 'configuration', monitor: activityMonitor(stored) }); await appendLog({event:enabled?'monitor.resumed':'monitor.paused',level:'info',monitorId:id,monitorName:stored.name}); }
      return stored ? toMonitorView(stored) : null;
    }),
    remove: (id: string) => run(async () => {
      const stored = (await listStoredMonitors()).find(monitor => monitor.id === id);
      const removed = await removeStoredMonitor(id);
      if (removed && stored) { hub.emitActivity({ kind: 'monitor.changed', origin: 'configuration', monitor: activityMonitor(stored) }); await appendLog({event:'monitor.deleted',level:'warning',monitorId:id,monitorName:stored.name}); }
      return removed;
    }),
    heartbeat: (id:string, token:string) => run(async () => {
      const stored=(await listStoredMonitors()).find(item=>item.id===id);
      const hash=createHash('sha256').update(token).digest();
      if(stored?.probe?.type!=='heartbeat'||!stored.probe.tokenHash||!timingSafeEqual(hash,Buffer.from(stored.probe.tokenHash,'hex')))return false;
      await updateStoredMonitor(id,item=>{item.probe!.lastBeatAt=new Date().toISOString();});
      await appendLog({event:'heartbeat.received',level:'info',monitorId:id,monitorName:stored.name,actor:'heartbeat'});
      await runStoredMonitor(id,true);await logQueue;return true;
    }),
    replace: (id:string, input:unknown) => run(async () => {
      const configuration=await validateMonitorConfiguration(input);
      const release=await acquireMonitorRunLock(id);
      try {
        const stored=await updateStoredMonitor(id,monitor=>{delete monitor.probe;delete monitor.notificationPolicy;delete monitor.incident;delete monitor.pendingNotifications;Object.assign(monitor,configuration);monitor.result=null;monitor.nextRunAt=new Date().toISOString();});
        if(stored){hub.emitActivity({kind:'monitor.changed',origin:'configuration',monitor:activityMonitor(stored)});await appendLog({event:'monitor.reconfigured',level:'info',monitorId:id,monitorName:stored.name});}
        return stored?toMonitorView(stored):null;
      } finally {await release();}
    }),
    updateSettings: (id:string, input:Record<string,unknown>) => run(async () => {
      const updates:Record<string,string|number>={};
      const policy = input.notificationPolicy === undefined ? undefined : parsePolicy(input.notificationPolicy);
      const acknowledge = input.acknowledgeIncident;
      if (acknowledge !== undefined && typeof acknowledge !== 'string') throw new Error('Invalid incident');
      if(input.name!==undefined){if(typeof input.name!=='string'||!input.name.trim()||input.name.length>120)throw new Error('Invalid name');updates.name=input.name.trim();}
      for(const [key,min,max] of [['intervalSeconds',10,86400],['timeoutSeconds',1,120]] as const)if(input[key]!==undefined){const n=Number(input[key]);if(!Number.isInteger(n)||n<min||n>max)throw new Error('Invalid interval');updates[key]=n;}
      const stored=await updateStoredMonitor(id, monitor => {
        if (typeof acknowledge === 'string') {
          if (!monitor.incident || monitor.incident.id !== acknowledge) throw new Error('Incident has changed');
          monitor.incident.acknowledgedBy ??= actorContext.getStore() ?? 'operator';
        }
        if (policy) monitor.notificationPolicy = policy;
        Object.assign(monitor,updates);
      });
      if(stored){hub.emitActivity({kind:'monitor.changed',origin:'configuration',monitor:activityMonitor(stored)});await appendLog({event:'monitor.updated',level:'info',monitorId:id,monitorName:stored.name});}
      return stored?toMonitorView(stored):null;
    }),
    async batch(action:'run'|'pause'|'resume'|'delete',ids:string[]) {
      if(!['run','pause','resume','delete'].includes(action)||!Array.isArray(ids)||ids.length>100||!ids.length||ids.some(id=>! /^[a-f\d-]{36}$/i.test(id)))throw new Error('Invalid batch');
      const results:{id:string;ok:boolean}[]=[];const unique=[...new Set(ids)];
      for(let index=0;index<unique.length;index+=4)results.push(...await Promise.all(unique.slice(index,index+4).map(async id=>{try{return {id,ok:Boolean(action==='run'?await service.run(id):action==='delete'?await service.remove(id):await service.setEnabled(id,action==='resume'))};}catch{return {id,ok:false};}})));
      return {results};
    },
    runDue: () => run(async()=>{await runDueMonitors();await logQueue;}),
    startScheduler(intervalMs = 5_000) {
      if (!Number.isFinite(intervalMs) || intervalMs < 100) throw new Error('Scheduler interval must be at least 100ms.');
      let pending: Promise<void> | undefined;
      const tick = () => {
        if (pending) return;
        pending = run(runDueMonitors).catch(() => undefined).finally(() => { pending = undefined; });
      };
      const timer = setInterval(tick, intervalMs);
      timer.unref();
      tick();
      return async () => { clearInterval(timer); await pending; await logQueue; };
    },
  };
  return service;
}
