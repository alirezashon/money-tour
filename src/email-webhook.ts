import { randomUUID } from 'node:crypto';
import { chmodSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { verifyNotificationWebhook } from './email.js';
import type { IncidentNotice } from './types.js';

export interface EmailWebhookOptions {
  secret: string;
  receiptFile: string;
  notify: (notice: IncidentNotice, signal: AbortSignal) => Promise<void>;
}

async function limitedBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 65536) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    return Buffer.concat(chunks, length);
  } finally { reader.releaseLock(); }
}

export function createEmailWebhookHandler(options: EmailWebhookOptions) {
  if (Buffer.byteLength(options.secret) < 32) throw new Error('Webhook signing secret must be at least 32 bytes');
  mkdirSync(dirname(options.receiptFile), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(options.receiptFile);
  chmodSync(options.receiptFile, 0o600);
  db.exec('PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS mail_receipts (id TEXT PRIMARY KEY, token TEXT, until INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS mail_receipts_expiry ON mail_receipts(until)');
  const claim = db.prepare('INSERT OR IGNORE INTO mail_receipts(id, token, until) VALUES (?, ?, ?)');
  const prune = db.prepare('DELETE FROM mail_receipts WHERE until <= ?');
  const find = db.prepare('SELECT token FROM mail_receipts WHERE id = ?');
  const finish = db.prepare('UPDATE mail_receipts SET token=NULL, until=? WHERE id=? AND token=?');
  const release = db.prepare('DELETE FROM mail_receipts WHERE id=? AND token=?');
  const reply = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store' } });
  return {
    close: () => db.close(),
    async handle(request: Request): Promise<Response> {
      if (request.method !== 'POST') return reply(405);
      const signature = request.headers.get('x-swagger-monitor-signature');
      if (!signature || !/^sha256=[0-9a-f]{64}$/.test(signature)) return reply(401);
      if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return reply(415);
      if (Number(request.headers.get('content-length')) > 65536) return reply(413);
      const raw = await limitedBody(request);
      if (!raw) return reply(413);
      const notice = verifyNotificationWebhook(raw, signature, options.secret);
      if (!notice) return reply(401);
      const now = Date.now();
      const token = randomUUID();
      prune.run(now);
      if (!claim.run(notice.id, token, now + 120_000).changes) return reply(find.get(notice.id)?.token === null ? 204 : 503);
      try {
        await options.notify(notice, AbortSignal.timeout(15_000));
        finish.run(now + 3_720_000, notice.id, token);
        return reply(204);
      } catch {
        release.run(notice.id, token);
        return reply(503);
      }
    },
  };
}
