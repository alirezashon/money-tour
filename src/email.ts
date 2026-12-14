import { createHmac, timingSafeEqual } from 'node:crypto';
import { loadFeature } from './features.js';
import { validNotificationCategory, type IncidentNotice, type NotificationCategory } from './types.js';

export interface EmailOptions {
  host: string;
  port?: number;
  security?: 'tls' | 'starttls';
  tlsCa?: string | string[];
  user: string;
  password: string;
  from: string;
  to: string[];
  routes?: Partial<Record<NotificationCategory, string[]>>;
}
function mailbox(value: string) {
  if (typeof value !== 'string' || value.length > 254 || !/^[\w.+%-]+@[\w.-]+\.[a-z]{2,}$/i.test(value)) throw new Error('Invalid notification mailbox');
  return value;
}
function recipients(values: string[]) {
  if (!Array.isArray(values) || !values.length || values.length > 25) throw new Error('Expected 1–25 notification recipients');
  return [...new Set(values.map(mailbox))];
}
export function notificationMessage(notice: IncidentNotice) {
  const name = notice.monitor.name.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 120);
  const status = notice.event === 'failure' ? 'Down' : 'Recovered';
  return {
    subject: `[Money Tour][${notice.category}] ${status} · ${name}`,
    text: [`${name} · ${status}`, notice.at, `Category: ${notice.category}`, `Incident: ${notice.incidentId}`].join('\n'),
  };
}
export function createEmailNotifier(options: EmailOptions) {
  const from = mailbox(options.from);
  const defaults = recipients(options.to);
  const destinations = new Map(Object.entries(options.routes ?? {}).map(([category, values]) => {
    if (!validNotificationCategory(category) || !values) throw new Error('Invalid notification route');
    return [category, recipients(values)] as const;
  }));
  const port = options.port ?? 465;
  if (!options.host || !options.user || !options.password || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Expected authenticated SMTP and a valid port');
  const transportOptions = {
    host: options.host, port, secure: (options.security ?? (port === 587 ? 'starttls' : 'tls')) === 'tls', requireTLS: true, tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true, ca: options.tlsCa },
    auth: { user: options.user, pass: options.password }, connectionTimeout: 4000, greetingTimeout: 4000, socketTimeout: 8000,
    disableFileAccess: true, disableUrlAccess: true,
  };
  let transport: ReturnType<typeof import('nodemailer').createTransport> | undefined;
  return async (notice: IncidentNotice, signal?: AbortSignal) => {
    signal?.throwIfAborted();
    if (!transport) { const nodemailer = await loadFeature('email'); signal?.throwIfAborted(); transport = nodemailer.createTransport(transportOptions); }
    const domain = from.slice(from.lastIndexOf('@') + 1);
    const thread = '<' + notice.incidentId + '.incident@' + domain + '>';
    const info = await transport!.sendMail({
      from, bcc: destinations.get(notice.category) ?? defaults, ...notificationMessage(notice),
      messageId: notice.event === 'failure' ? thread : '<' + notice.id + '@' + domain + '>',
      ...(notice.event === 'recovery' ? { inReplyTo: thread, references: thread } : {}),
      headers: { 'X-Money-Tour-Category': notice.category, 'X-Money-Tour-Incident': notice.incidentId },
    });
    if (!info.accepted.length || info.rejected.length) throw new Error('Notification recipients rejected');
  };
}

const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Authenticate the exact bytes and retain only fields allowed into an email. */
export function verifyNotificationWebhook(raw: Uint8Array, signature: string | null, secret: string, now = Date.now()): IncidentNotice | null {
  if (raw.byteLength > 65536 || Buffer.byteLength(secret) < 32 || !signature || !/^sha256=[0-9a-f]{64}$/.test(signature)) return null;
  const expected = createHmac('sha256', secret).update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))) return null;
  try {
    const { id, incidentId, event, at, category, monitor } = JSON.parse(Buffer.from(raw).toString('utf8'));
    if (![id, incidentId, monitor?.id].every(value => typeof value === 'string' && idPattern.test(value)) ||
        !['failure', 'recovery'].includes(event) || !validNotificationCategory(category) ||
        typeof monitor.name !== 'string' || !monitor.name.trim() || monitor.name.length > 120 || typeof at !== 'string') return null;
    const time = Date.parse(at);
    if (!Number.isFinite(time) || time < now - 3_600_000 || time > now + 60_000) return null;
    return { id, incidentId, event, category, at: new Date(time).toISOString(), monitor: { id: monitor.id, name: monitor.name } };
  } catch { return null; }
}
