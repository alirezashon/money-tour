export const MONITOR_METHODS = ["GET", "HEAD", "OPTIONS"] as const;

export type MonitorMethod = (typeof MONITOR_METHODS)[number];
export type MonitorStatus = "unknown" | "up" | "down";
export interface PublicMonitorStatus {
  id: string;
  name: string;
  enabled: boolean;
  status: MonitorStatus;
  checkedAt: string | null;
  latencyMs: number | null;
}
export type MonitorEvent = "failure" | "recovery";

export const NOTIFICATION_CATEGORIES = ['application', 'network', 'infrastructure', 'heartbeat'] as const;
export type NotificationCategory = string;
export function validNotificationCategory(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value) && !['constructor','prototype'].includes(value);
}
export interface IncidentNotice {
  id: string;
  incidentId: string;
  event: MonitorEvent;
  category: NotificationCategory;
  monitor: { id: string; name: string };
  at: string;
}
export interface Incident {
  id: string;
  openedAt: string;
  announced: boolean;
  failures?: number;
  acknowledgedBy?: string;
}
export interface NotificationPolicy {
  category?: NotificationCategory;
  events?: MonitorEvent[];
  channels?: Array<'webhook' | 'host'>;
  failures?: number;
  owner?: string;
  maintenanceUntil?: string;
}
export interface PendingNotification {
  notice: IncidentNotice;
  channel: 'webhook' | 'host';
  attempts: number;
  dueAt: number;
  result: MonitorResult;
}

export interface MonitorParameter {
  name: string;
  in: "path" | "query" | "header" | "cookie";
  required: boolean;
  description: string;
  type: string;
}

export interface MonitorOperation {
  serverUrl?: string;
  method: string;
  path: string;
  summary: string;
  operationId: string;
  tags: string[];
  description: string;
  parameters: MonitorParameter[];
  responses: Array<{ status: string; description: string }>;
  requiresAuth: boolean;
}

export interface MonitorResult {
  traceId?: string;
  spanId?: string;
  status: MonitorStatus;
  checkedAt: string;
  statusCode: number | null;
  latencyMs: number | null;
  message: string;
  metrics?: Record<string, number>;
}

export const PROBE_TYPES = ['http', 'http2', 'tcp', 'tls', 'dns', 'udp', 'websocket', 'smtp', 'imap', 'pop3', 'ftp', 'ssh', 'redis', 'mqtt', 'ping', 'file', 'disk', 'system', 'heartbeat', 'custom'] as const;
export type ProbeType = typeof PROBE_TYPES[number];
export interface ProbeConfiguration {
  type: ProbeType;
  target?: string;
  port?: number;
  secure?: boolean;
  method?: string;
  body?: string;
  contains?: string;
  jsonPath?: string;
  jsonEquals?: string;
  recordType?: string;
  send?: string;
  username?: string;
  password?: string;
  minDays?: number;
  maxAgeSeconds?: number;
  minFreePercent?: number;
  maxMemoryPercent?: number;
  maxCpuPercent?: number;
  maxLatencyMs?: number;
  tokenHash?: string;
  lastBeatAt?: string;
  adapter?: string;
  config?: Record<string, unknown>;
  allowMutation?: boolean;
}
export type MonitorConfiguration = Omit<StoredMonitor, 'id' | 'createdAt' | 'updatedAt' | 'nextRunAt' | 'result'>;
export interface MonitorLog {
  id: string;
  at: string;
  level: 'info' | 'warning' | 'error';
  event: string;
  monitorId: string;
  monitorName: string;
  actor: string;
  result?: MonitorResult;
}
export interface LogReportFilter {
  from?: string;
  until?: string;
  monitorIds?: string[];
  statuses?: Array<MonitorStatus | 'none'>;
  level?: MonitorLog['level'];
  search?: string;
}
export interface LogQuery { monitorId?: string; level?: string; event?: string; search?: string; before?: string; limit?: number; }
export interface MonitorData { version: 1; monitors: StoredMonitor[]; logs?: MonitorLog[]; }
export interface MonitorStorage {
  read(): Promise<MonitorData | null>;
  write(data: MonitorData): Promise<void>;
  /** Must serialize across all writers that share this storage. */
  lock(name: string): Promise<() => void | Promise<void>>;
}
export interface CustomProbe {
  title: string;
  check(config: Readonly<Record<string, unknown>>, context: { signal: AbortSignal }): Promise<{ ok: boolean; metrics?: Record<string, number> }>;
}

export interface MonitorActivity {
  id: string;
  runId?: string;
  kind: "check.started" | "check.completed" | "monitor.changed";
  origin: "preview" | "manual" | "scheduled" | "configuration";
  at: string;
  monitor: { id: string; name: string; method: string; path: string };
  result?: MonitorResult;
}

export interface LiveSnapshot {
  monitors: MonitorView[];
  activities: MonitorActivity[];
  activeChecks: MonitorActivity[];
  serverTime: string;
}

export interface StoredMonitor {
  id: string;
  name: string;
  sourceUrl: string;
  serverUrl: string;
  operation: MonitorOperation;
  pathParameters: Record<string, string>;
  queryParameters: Record<string, string>;
  headers: Record<string, string>;
  intervalSeconds: number;
  timeoutSeconds: number;
  expectedStatus: string;
  webhookUrl: string;
  webhookSecret: string;
  webhookEvents: MonitorEvent[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  nextRunAt: string;
  result: MonitorResult | null;
  probe?: ProbeConfiguration;
  notificationPolicy?: NotificationPolicy;
  incident?: Incident;
  pendingNotifications?: PendingNotification[];
}

export type MonitorView = Omit<
  StoredMonitor,
  | "pendingNotifications"
  | "pathParameters"
  | "queryParameters"
  | "headers"
  | "webhookUrl"
  | "webhookSecret"
  | "probe"
> & {
  hasCredentials: boolean;
  headerNames: string[];
  hasWebhook: boolean;
  probeType?: ProbeType;
  probeCriteria?: Pick<ProbeConfiguration, 'recordType' | 'minDays' | 'maxAgeSeconds' | 'minFreePercent' | 'maxCpuPercent' | 'maxMemoryPercent' | 'maxLatencyMs'> & { matchesContent: boolean };
};
