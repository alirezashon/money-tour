import { AsyncLocalStorage } from 'node:async_hooks';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import type { CustomProbe, MonitorActivity, MonitorStorage, IncidentNotice, NotificationPolicy } from '../types.js';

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
