import { validNotificationCategory, type NotificationCategory, type NotificationPolicy, type StoredMonitor } from '../types.js';
import { monitorContext } from './context.js';

export function parsePolicy(value: unknown): NotificationPolicy {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid notification policy');
  const policy: NotificationPolicy = {};
  for (const [key, v] of Object.entries(value)) {
    if (v === null || v === undefined || v === '') continue;
    switch (key) {
      case 'category':
        if (!validNotificationCategory(v)) throw new Error('Invalid notification category');
        policy.category = v; break;
      case 'failures':
        if (!Number.isInteger(v) || v < 1 || v > 20) throw new Error('Invalid failure threshold');
        policy.failures = v; break;
      case 'events':
        if (!Array.isArray(v) || !v.every(e => e === 'failure' || e === 'recovery')) throw new Error('Invalid notification events');
        policy.events = [...new Set(v)]; break;
      case 'channels':
        if (!Array.isArray(v) || !v.every(c => c === 'webhook' || c === 'host')) throw new Error('Invalid notification channels');
        policy.channels = [...new Set(v)]; break;
      case 'maintenanceUntil':
        if (typeof v !== 'string' || !Number.isFinite(Date.parse(v))) throw new Error('Invalid maintenance end');
        policy.maintenanceUntil = new Date(v).toISOString(); break;
      case 'owner':
        if (typeof v !== 'string' || v.length > 100 || /[\u0000-\u001f]/.test(v)) throw new Error('Invalid owner');
        policy.owner = v.trim(); break;
      default: throw new Error('Unknown notification policy field');
    }
  }
  return policy;
}

export function effectivePolicy(monitor: StoredMonitor): NotificationPolicy {
  const config = monitorContext.getStore();
  const category = monitor.notificationPolicy?.category ?? config?.notificationDefaults?.category ?? notificationCategory(monitor);
  const categoryPolicy = config?.categoryPolicies && Object.hasOwn(config.categoryPolicies, category) ? config.categoryPolicies[category] : undefined;
  return { ...config?.notificationDefaults, ...categoryPolicy, ...monitor.notificationPolicy, category };
}

export function notificationCategory(monitor: StoredMonitor): NotificationCategory {
  switch (monitor.probe?.type) {
    case 'heartbeat': return 'heartbeat';
    case 'file': case 'disk': case 'system': return 'infrastructure';
    case 'dns': case 'tcp': case 'udp': case 'tls': case 'ping': case 'ssh': return 'network';
    default: return 'application';
  }
}
