import { AsyncLocalStorage } from 'node:async_hooks';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import type { CustomProbe, MonitorActivity, MonitorStorage, IncidentNotice, NotificationPolicy } from '../types.js';
import type { SloOptions } from './telemetry.js';

export interface MonitorOptions {
  dataDir?: string;
  encryptionKey?: string;
  storage?: MonitorStorage;
  allowedHosts?: string[];
  fileRoots?: string[];
  allowSystemProbes?: boolean;
  allowPing?: boolean;
  customProbes?: Record<string, CustomProbe>;
  maxLogs?: number;
  scheduledCheckLogs?: 'all' | 'completed';
  logRetentionDays?: number;
  notificationDefaults?: NotificationPolicy;
  categoryPolicies?: Record<string, NotificationPolicy>;
  /** Deliver a minimal incident notice using a host-owned destination. */
  notify?: (notice: IncidentNotice, signal: AbortSignal) => Promise<void>;
  tlsCa?: string | string[];
  slo?: SloOptions;
  /** Propagate W3C trace context to HTTP checks and retain IDs with results. */
  traceContext?: boolean;
  /** Connect a host-owned OpenTelemetry SDK without adding an SDK dependency. */
  onCheck?: (activity: MonitorActivity) => void | Promise<void>;
}
export const actorContext = new AsyncLocalStorage<string>();
export const monitorContext = new AsyncLocalStorage<MonitorOptions & {
  emitActivity?: (activity: Omit<MonitorActivity, 'id' | 'at'>) => void;
}>();
export function storageDirectory() {
  return resolve(monitorContext.getStore()?.dataDir || process.env.MONITOR_STORE_DIR || join(homedir(), '.swagger-monitor'));
}
export function configuredKey() {
  return monitorContext.getStore()?.encryptionKey || process.env.MONITOR_ENCRYPTION_KEY;
}
