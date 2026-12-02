import { randomUUID } from 'node:crypto';
import { monitorContext } from './context.js';
import type { MonitorActivity, StoredMonitor } from '../types.js';

export function activityMonitor(monitor: Pick<StoredMonitor, 'id' | 'name' | 'operation'>) {
  return { id: monitor.id, name: monitor.name, method: monitor.operation.method, path: monitor.operation.path };
}
export function emitActivity(activity: Omit<MonitorActivity, 'id' | 'at'>) {
  monitorContext.getStore()?.emitActivity?.(activity);
}
export function createActivityHub() {
  const activities: MonitorActivity[] = [];
  const activeChecks = new Map<string, MonitorActivity>();
  const listeners = new Set<() => void>();
  return {
    emitActivity(input: Omit<MonitorActivity, 'id' | 'at'>) {
      const activity: MonitorActivity = { ...input, id: randomUUID(), at: new Date().toISOString() };
      activities.unshift(activity);
      activities.length = Math.min(60, activities.length);
      if (activity.runId && activity.kind === 'check.started') activeChecks.set(activity.runId, activity);
      if (activity.runId && activity.kind === 'check.completed') activeChecks.delete(activity.runId);
      for (const listener of listeners) {
        try { listener(); } catch { /* A disconnected viewer must not affect a check. */ }
      }
    },
    snapshot() { return { activities: [...activities], activeChecks: [...activeChecks.values()] }; },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
