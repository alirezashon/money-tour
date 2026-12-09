import { createHmac, randomUUID } from 'node:crypto';
import type { IncidentNotice, MonitorEvent, MonitorResult, PendingNotification, StoredMonitor } from '../types.js';
import { monitorContext } from './context.js';
import { validatePublicHttpUrl } from './guard.js';
import { appendLog } from './logs.js';
import { publicTransport } from './public-transport.js';
import { updateStoredMonitor } from './store.js';

import { effectivePolicy } from './notification-policy.js';

const backoff = [10_000, 30_000, 120_000, 300_000];
const channels = ['webhook', 'host'] as const;

function muted(monitor: StoredMonitor) {
  return Date.parse(effectivePolicy(monitor).maintenanceUntil ?? '') > Date.now();
}

// Called inside the same storage transaction as the new check result.
export function recordTransition(monitor: StoredMonitor, result: MonitorResult) {
  if (!monitor.incident && monitor.result?.status === 'down') {
    // An existing 0.5.x outage has already had its failure notification.
    monitor.incident = { id: randomUUID(), openedAt: monitor.result.checkedAt, announced: true };
  }
  const policy = effectivePolicy(monitor);
  let event: MonitorEvent;
  if (result.status === 'down') {
    monitor.incident ??= { id: randomUUID(), openedAt: result.checkedAt, announced: false };
    monitor.incident.failures = (monitor.incident.failures ?? 0) + 1;
    if (monitor.incident.announced || muted(monitor) || monitor.incident.failures < (policy.failures ?? 1)) return;
    monitor.incident.announced = true;
    event = 'failure';
  } else if (result.status === 'up' && monitor.incident) {
    if (!monitor.incident.announced) { delete monitor.incident; return; }
    event = 'recovery';
  } else return;

  const notice: IncidentNotice = {
    id: randomUUID(), incidentId: monitor.incident.id, at: result.checkedAt, event,
    category: policy.category!, monitor: { id: monitor.id, name: monitor.name },
  };
  if (event === 'recovery') delete monitor.incident;
  if (policy.events && !policy.events.includes(event)) return;
  const targets = (policy.channels ?? channels).filter(channel => channel === 'host'
    ? Boolean(monitorContext.getStore()?.notify)
    : Boolean(monitor.webhookUrl && (policy.events ?? monitor.webhookEvents).includes(event)));
  for (const channel of targets) {
    const queue = monitor.pendingNotifications ??= [];
    // A bounded backlog preserves recent transitions during a prolonged outage.
    if (queue.length >= 64) queue.shift();
    queue.push({ channel, notice, result, attempts: 0, dueAt: Date.now() });
  }
}

async function deliverWebhook(monitor: StoredMonitor, job: PendingNotification, signal: AbortSignal) {
  const target = await validatePublicHttpUrl(monitor.webhookUrl);
  const { notice, result } = job;
  const payload = JSON.stringify({ ...notice, monitor: { ...notice.monitor, method: monitor.operation.method, path: monitor.operation.path }, result });
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-swagger-monitor-event': notice.event };
  if (monitor.webhookSecret) headers['x-swagger-monitor-signature'] = 'sha256=' + createHmac('sha256', monitor.webhookSecret).update(payload).digest('hex');
  const response = await publicTransport.fetch(target, { method: 'POST', headers, body: payload, cache: 'no-store', redirect: 'manual', signal });
  await response.body?.cancel().catch(() => undefined);
  if (response.ok) return 'delivered';
  return [408, 425, 429].includes(response.status) || response.status >= 500 ? 'retry' : 'failed';
}

export function deliveryDue(monitor: StoredMonitor, now = Date.now()) {
  return !muted(monitor) && channels.some(channel => (monitor.pendingNotifications?.find(job => job.channel === channel)?.dueAt ?? Infinity) <= now);
}

// Callers hold the monitor run lock. Preserve order independently on each channel.
export async function drainNotifications(monitor: StoredMonitor) {
  if (muted(monitor)) return;
  for (const channel of channels) {
    const job = monitor.pendingNotifications?.find(row => row.channel === channel);
    if (!job || job.dueAt > Date.now()) continue;
    let outcome: 'delivered' | 'retry' | 'failed' = 'retry';
    if (Date.now() - Date.parse(job.notice.at) >= 3_600_000) outcome = 'failed';
    else try {
      const signal = AbortSignal.timeout(channel === 'webhook' ? 5_000 : 15_000);
      if (channel === 'webhook') outcome = await deliverWebhook(monitor, job, signal);
      else {
        const notify = monitorContext.getStore()?.notify;
        if (notify) {
          let stop: (() => void) | undefined;
          const deadline = new Promise<never>((_, reject) => {
            stop = () => reject(new Error('Notification deadline exceeded'));
            signal.addEventListener('abort', stop, { once: true });
          });
          try { await Promise.race([notify(job.notice, signal), deadline]); outcome = 'delivered'; }
          finally { if (stop) signal.removeEventListener('abort', stop); }
        }
        else outcome = 'failed';
      }
    } catch { /* Delivery errors can contain transport credentials. */ }
    if (outcome === 'retry' && job.attempts >= backoff.length) outcome = 'failed';
    await updateStoredMonitor(monitor.id, stored => {
      const queue = stored.pendingNotifications ?? [];
      const item = queue.find(row => row.notice.id === job.notice.id && row.channel === channel);
      if (!item) return;
      if (outcome === 'retry') {
        item.dueAt = Date.now() + backoff[item.attempts];
        item.attempts++;
      } else stored.pendingNotifications = queue.filter(row => row !== item);
    });
    const prefix = channel === 'webhook' ? 'webhook' : 'notification';
    await appendLog({ event: prefix + '.' + outcome, level: outcome === 'delivered' ? 'info' : 'warning', monitorId: monitor.id, monitorName: monitor.name }).catch(() => undefined);
  }
}
