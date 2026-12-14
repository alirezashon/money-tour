import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { exportChunks } from './core/log-report.js';
import type { LogReportFilter } from './types.js';
import { extname } from 'node:path';
import { fontAsset } from './features.js';
import { createMonitorService, MonitorStoreError, MonitorValidationError, OpenApiError, type MonitorOptions } from './index.js';

export const DEFAULT_SPEC_URL = 'https://fakerestapi.azurewebsites.net/swagger/v1/swagger.json';
export type MonitorPermission = 'read' | 'run' | 'manage';
export interface MonitorIdentity { subject: string; permissions: MonitorPermission[]; }
export interface HandlerOptions extends MonitorOptions {
  /** URL prefix owned by this package. Defaults to /monitor. */
  basePath?: string;
  /** Browser-facing origin when running behind a reverse proxy. */
  publicOrigin?: string;
  specUrl?: string;
  accessToken?: string;
  scheduler?: boolean;
  schedulerIntervalMs?: number;
  defaultLanguage?: 'fa'|'en'|'ar';
  /** System fonts by default; Vazirmatn is downloaded only when explicitly enabled. */
  font?: 'system' | 'vazirmatn';
  /** For embedding behind the host application's own authentication. */
  allowUnauthenticated?: boolean;
  authorize?: (request: IncomingMessage) => MonitorIdentity | null | Promise<MonitorIdentity | null>;
  onUnauthorized?: (request: IncomingMessage, response: ServerResponse) => void | Promise<void>;
  publicStatus?: boolean;
  branding?: { name?: string; tagline?: string };
}
export interface ServerOptions extends HandlerOptions {
  host?: string;
  port?: number;
}
export function normalizeBasePath(value = '/monitor'): string {
  if (value === '/') return '';
  const path = value.replace(/\/+$/, '');
  if (!/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+$/.test(path)) throw new Error('basePath must be an absolute path such as /monitor or /monit.');
  return path;
}

class HttpError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}
function equal(left: string, right: string) {
  return timingSafeEqual(createHash('sha256').update(left).digest(), createHash('sha256').update(right).digest());
}
async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 128_000) throw new HttpError('حجم درخواست بیش از حد مجاز است.', 413);
    chunks.push(Buffer.from(chunk));
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new HttpError('قالب JSON معتبر نیست.'); }
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError('درخواست معتبر نیست.');
  return value as Record<string, unknown>;
}

function createHandler(options: HandlerOptions) {
  if (options.font !== undefined && options.font !== 'system' && options.font !== 'vazirmatn') throw new Error('Invalid font.');
  const basePath = normalizeBasePath(options.basePath);
  const language = options.defaultLanguage === 'fa' || options.defaultLanguage === 'ar' ? options.defaultLanguage : 'en';
  let publicOrigin: string | undefined;
  if (options.publicOrigin) {
    const origin = new URL(options.publicOrigin);
    if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw new Error('publicOrigin must contain only an HTTP(S) origin.');
    publicOrigin = origin.origin;
  }
  const accessToken = options.accessToken ?? '';
  const specUrl = options.specUrl ?? DEFAULT_SPEC_URL;
  const service = createMonitorService(options);
  const sessionKey = randomBytes(32);
  const makeSession=()=>{const value=`${Date.now()+43200000}.${randomBytes(16).toString('hex')}`;return `${value}.${createHmac('sha256',sessionKey).update(value).digest('hex')}`;};
  const cookieName = `swagger_monitor_${createHash('sha256').update(basePath).digest('hex').slice(0, 12)}`;
  const authenticated = (request: IncomingMessage) => {
    if(!accessToken||equal(request.headers.authorization??'',`Bearer ${accessToken}`))return true;
    const cookie=(request.headers.cookie??'').split(';').map(item=>item.trim()).find(item=>item.startsWith(`${cookieName}=`))?.slice(cookieName.length+1)??'';
    const [expires,nonce,signature]=cookie.split('.');
    return /^\d{13}$/.test(expires??'')&&Number(expires)>Date.now()&&/^[a-f\d]{32}$/.test(nonce??'')&&equal(signature??'',createHmac('sha256',sessionKey).update(`${expires}.${nonce}`).digest('hex'));
  };
  const streams = new Set<ServerResponse>();
  const stopScheduler = options.scheduler === false ? undefined : service.startScheduler(options.schedulerIntervalMs);
  const handle = async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    const url = new URL(request.url ?? '/', 'http://monitor.invalid');
    // Return before touching headers, response, URL or request body for the host's routes.
    if (basePath && url.pathname !== basePath && !url.pathname.startsWith(`${basePath}/`)) return false;
    response.setHeader('cache-control', 'no-store');
    response.setHeader('x-content-type-options', 'nosniff');
    response.setHeader('referrer-policy', 'no-referrer');
    response.setHeader('content-security-policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const send = (data: unknown, status = 200) => { json(response, { data, error: null }, status); return true; };
    try {
      const secure = Boolean((request.socket as IncomingMessage['socket'] & { encrypted?: boolean }).encrypted);
      const requestHost = new URL(publicOrigin ?? `${secure ? 'https' : 'http'}://${request.headers.host || 'invalid'}`);
      if (request.headers.origin && request.headers.origin !== requestHost.origin) throw new HttpError('مبدأ درخواست مجاز نیست.', 403);
      if (request.headers['sec-fetch-site'] === 'cross-site') throw new HttpError('مبدأ درخواست مجاز نیست.', 403);
      if (basePath && url.pathname === basePath) {
        response.writeHead(308, { location: `${basePath}/${url.search}` }); response.end(); return true;
      }
      const path = url.pathname.slice(basePath.length) || '/';
      const method = request.method ?? 'GET';
      const heartbeat = path.match(/^\/api\/monitor\/([a-f\d-]{36})\/heartbeat$/i);
      if(heartbeat && method==='POST') {
        const token=request.headers['x-monitor-heartbeat-token'];
        if(typeof token!=='string'||token.length>512||!await service.heartbeat(heartbeat[1]!,token))throw new HttpError('کلید ضربان معتبر نیست.',401);
        return send({accepted:true});
      }
      const identity = options.authorize ? await options.authorize(request) : authenticated(request) ? {subject:'admin',permissions:['read','run','manage'] as MonitorPermission[]} : null;
      const publicStatus=options.publicStatus ?? !options.authorize;
      const isPublic = publicStatus && (['/status','/api/config','/api/monitor/status','/api/monitor/public-spec'].includes(path)||/^\/(?:money-tour\.webp|theme\.js|app\.(?:js|css)|styles\.css|fonts\/[a-zA-Z0-9_.-]+\.(?:woff2|css))$/.test(path));
      if(options.authorize&&!identity&&!isPublic) {
        if(options.onUnauthorized){await options.onUnauthorized(request,response);return true;}
        throw new HttpError('کلید دسترسی لازم است.',401);
      }
      const requirePermission=(permission:MonitorPermission)=>{if(!identity)throw new HttpError('کلید دسترسی لازم است.',401);if(!identity.permissions.includes(permission))throw new HttpError('دسترسی لازم برای این عملیات وجود ندارد.',403);};
      const act=<T>(work:()=>T)=>service.asActor(identity?.subject??'anonymous',work);
      if(identity&&!isPublic)requirePermission('read');
      if (path === '/healthz' && method === 'GET') return send({ status: 'ok' });
      if (method === 'GET' && path === '/health') return send({ status: 'ok', service: 'swagger-monitor' });
      if (method === 'GET' && path === '/api/config') return send({ defaultSpecUrl: specUrl, authenticated: Boolean(identity), basePath, permissions:identity?.permissions??[],authMode:options.authorize?'host':'token', capabilities:service.capabilities(),branding:options.branding??{} });
      if (method === 'POST' && path === '/api/session') {
        if(options.authorize)throw new HttpError('ورود توسط برنامهٔ میزبان مدیریت می‌شود.',403);
        const input = record(await readJson(request));
        if (typeof input.token !== 'string' || !equal(input.token, accessToken)) throw new HttpError('کلید دسترسی معتبر نیست.', 401);
        response.setHeader('set-cookie', `${cookieName}=${makeSession()}; HttpOnly; SameSite=Strict; Path=${basePath}/; Max-Age=43200${requestHost.protocol === 'https:' ? '; Secure' : ''}`);
        return send({ authenticated: true });
      }
      if (method === 'GET' && path === '/api/monitor/status') {if(!isPublic)requirePermission('read');return send((await service.list()).map(({ id, name, enabled, result }) => ({ id, name, enabled, status: result?.status ?? 'unknown', checkedAt: result?.checkedAt ?? null, latencyMs: result?.latencyMs ?? null })));}
      if (method === 'GET' && path === '/api/monitor/public-spec') {if(!isPublic)requirePermission('read');return send(await service.loadSpec(specUrl));}
      if (method === 'GET' && path === '/metrics') { requirePermission('read'); response.setHeader('content-type', 'text/plain; version=0.0.4; charset=utf-8'); response.end(await service.metrics()); return true; }
      if (path.startsWith('/api/')) {
        requirePermission('read');
        if (method === 'GET' && path === '/api/telemetry') return send(await service.telemetry());
        if (method==='GET'&&path==='/api/logs')return send(await service.logs({monitorId:url.searchParams.get('monitorId')??undefined,level:url.searchParams.get('level')??undefined,event:url.searchParams.get('event')??undefined,search:url.searchParams.get('search')??undefined,before:url.searchParams.get('before')??undefined,limit:Number(url.searchParams.get('limit')??100)}));
        if (method === 'POST' && path === '/api/logs/report') {
          const input = record(await readJson(request));
          const format = input.format ?? 'preview';
          if (format !== 'preview' && format !== 'csv' && format !== 'json') throw new HttpError('قالب گزارش معتبر نیست.');
          const report = await service.logReport(input.filter as LogReportFilter | undefined);
          if (format === 'preview') return send({ count: report.items.length, monitors: report.monitors });
          response.setHeader('content-type', format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8');
          response.setHeader('content-disposition', 'attachment; filename="money-tour-report.' + format + '"');
          response.setHeader('cache-control', 'no-store');
          try { await pipeline(Readable.from(exportChunks(report.items, format)), response); }
          catch (error) { if (!response.destroyed) throw error; }
          return true;
        }
        if(method==='POST'&&path==='/api/actions'){
          const input=record(await readJson(request));const action=input.action as 'run'|'pause'|'resume'|'delete';requirePermission(action==='run'?'run':'manage');return send(await act(()=>service.batch(action,input.ids as string[])));
        }
        if (path === '/api/monitor/live' && method === 'GET') {
          response.setHeader('content-type', 'text/event-stream; charset=utf-8');
          // Host compression middleware must not buffer small live events.
          response.setHeader('cache-control', 'no-store, no-transform');
          response.setHeader('connection', 'keep-alive');
          response.setHeader('x-accel-buffering', 'no');
          response.flushHeaders();
          streams.add(response);
          response.write('retry: 2000\n\n');
          let closed = false;
          let timer: ReturnType<typeof setTimeout> | undefined;
          let sending = false;
          let dirty = false;
          const sendSnapshot = async () => {
            if (closed) return;
            if (sending) { dirty = true; return; }
            sending = true;
            try {
              if(options.authorize){const current=await options.authorize(request);if(!current?.permissions.includes('read')){response.end();return;}}
              else if(!authenticated(request)){response.end();return;}
              const snapshot = await service.liveSnapshot();
              if (!closed && !response.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`)) {
                await new Promise<void>(resolve => {
                  const drained = () => { response.off('drain', drained); response.off('close', drained); resolve(); };
                  response.once('drain', drained); response.once('close', drained);
                });
              }
            } catch { response.end(); }
            finally { sending = false; if (dirty && !closed) { dirty = false; schedule(); } }
          };
          const schedule = () => {
            if (!timer && !closed) timer = setTimeout(() => { timer = undefined; void sendSnapshot(); }, 20);
          };
          const unsubscribe = service.subscribe(schedule);
          const heartbeat = setInterval(() => void sendSnapshot(), 15_000);
          const cleanup = () => { closed = true; clearTimeout(timer); clearInterval(heartbeat); unsubscribe(); streams.delete(response); };
          response.once('close', cleanup);
          await sendSnapshot();
          return true;
        }
        if (path === '/api/monitor' && method === 'GET') return send(await service.list());
        if (path === '/api/monitor' && method === 'POST') {requirePermission('manage');const input=await readJson(request);return send(await act(()=>service.create(input)), 201);}
        if (path === '/api/monitor/spec' && method === 'GET') {
          const source = url.searchParams.get('url');
          if (!source) throw new HttpError('نشانی Swagger لازم است.');
          return send(await service.loadSpec(source));
        }
        if (path === '/api/monitor/preview' && method === 'POST') {requirePermission('run');const input=await readJson(request);return send({ result: await act(()=>service.preview(input)) });}
        const match = path.match(/^\/api\/monitor\/([a-f\d-]{36})(\/run)?$/i);
        if (match) {
          const id = match[1]!;
          if(!match[2]&&method==='PUT'){requirePermission('manage');const input=await readJson(request);const updated=await act(()=>service.replace(id,input));if(!updated)throw new HttpError('پایش پیدا نشد.',404);return send(updated);}
          if (match[2] && method === 'POST') {requirePermission('run'); const result = await act(()=>service.run(id)); if (!result) throw new HttpError('پایش پیدا نشد.', 404); return send(result); }
          if (!match[2] && method === 'PATCH') {
            requirePermission('manage');
            const input = record(await readJson(request));
            if(input.enabled===undefined){const updated=await act(()=>service.updateSettings(id,input));if(!updated)throw new HttpError('پایش پیدا نشد.',404);return send(updated);}
            if (typeof input.enabled !== 'boolean') throw new HttpError('وضعیت فعال یا متوقف مشخص نشده است.');
            const enabled=input.enabled;const result = await act(()=>service.setEnabled(id, enabled));
            if (!result) throw new HttpError('پایش پیدا نشد.', 404);
            return send(result);
          }
          if (!match[2] && method === 'DELETE') {requirePermission('manage'); if (!await act(()=>service.remove(id))) throw new HttpError('پایش پیدا نشد.', 404); return send({ deleted: true }); }
        }
        throw new HttpError('مسیر API پیدا نشد.', 404);
      }
      if (method !== 'GET' && method !== 'HEAD') throw new HttpError('روش درخواست مجاز نیست.', 405);
      if(path==='/status'&&!isPublic)requirePermission('read');
      const asset = ['/', '/status','/logs','/telemetry'].includes(path) ? '/index.html' : path;
      if (!/^\/(?:index\.html|money-tour\.webp|theme\.js|app\.(?:js|css)|styles\.css|fonts\/[a-zA-Z0-9_.-]+\.(?:woff2|css))$/.test(asset)) throw new HttpError('پرونده پیدا نشد.', 404);
      let body: Buffer;
      try { body = asset.startsWith('/fonts/') && options.font === 'vazirmatn' ? await fontAsset(asset) : await readFile(new URL(`./public${asset}`, import.meta.url)); } catch { throw new HttpError('پرونده پیدا نشد.', 404); }
      if (asset === '/index.html') body = Buffer.from(body.toString('utf8').replaceAll('__MONITOR_FONT__', options.font === 'vazirmatn' ? '<link rel="stylesheet" href="' + basePath + '/fonts/vazirmatn.css">' : '').replaceAll('__MONITOR_BASE_PATH__', basePath).replaceAll('__MONITOR_LANGUAGE__', language).replaceAll('__MONITOR_DIRECTION__', language === 'en' ? 'ltr' : 'rtl'));
      response.setHeader('content-type', ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.webp': 'image/webp' } as Record<string, string>)[extname(asset)] ?? 'application/octet-stream');
      response.end(method === 'HEAD' ? undefined : body);
      return true;
    } catch (error) {
      const known = error instanceof HttpError || error instanceof OpenApiError || error instanceof MonitorValidationError;
      const status = known ? error.status : error instanceof MonitorStoreError ? 503 : 400;
      json(response, { data: null, error: { code: 'monitor.request_failed', message: known || error instanceof MonitorStoreError ? error.message : 'درخواست انجام نشد؛ نشانی و تنظیمات اتصال را بررسی کنید.' } }, status);
      return true;
    }
  };
  return { handle, service, basePath, async close() { for (const response of streams) response.end(); await stopScheduler?.(); await service.flush(); } };
}

/** Mount on a host server without claiming any routes outside basePath. */
export function createMonitorHandler(options: HandlerOptions = {}) {
  if (!options.accessToken && !options.authorize && !options.allowUnauthenticated) throw new Error('An accessToken or authorize callback is required, or explicitly use allowUnauthenticated behind host authentication.');
  return createHandler(options);
}

export async function createMonitorServer(options: ServerOptions = {}) {
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? 4310;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Port must be an integer between 0 and 65535.');
  if ((!['127.0.0.1', 'localhost', '::1'].includes(host) || options.publicOrigin) && !options.accessToken && !options.authorize) throw new Error('MONITOR_ACCESS_TOKEN is required for a non-loopback host or public origin.');
  const handler = createHandler(options);
  let actualPort = port;
  const server = createServer(async (request, response) => {
    try {
      const requestHost = new URL(`http://${request.headers.host || 'invalid'}`);
      if (['127.0.0.1', 'localhost', '::1'].includes(host) && !new Set(['127.0.0.1', 'localhost', '[::1]']).has(requestHost.hostname)) throw new HttpError('میزبان درخواست مجاز نیست.', 403);
      if ((requestHost.port || '80') !== String(actualPort)) throw new HttpError('درگاه درخواست مجاز نیست.', 403);
      if (!await handler.handle(request, response)) { response.writeHead(404); response.end('Not found'); }
    } catch { json(response, { data: null, error: { message: 'Request host is not allowed.' } }, 403); }
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  try { await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => { server.off('error', reject); resolve(); }); }); }
  catch (error) { await handler.close(); throw error; }
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Unable to resolve the server address.');
  actualPort = address.port;
  const origin = `http://${host.includes(':') ? `[${host}]` : host}:${actualPort}`;
  return {
    server, service: handler.service, basePath: handler.basePath, origin, url: `${origin}${handler.basePath}`,
    async close() {
      await handler.close();
      const closed = new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      server.closeIdleConnections();
      await closed;
    },
  };
}

function json(response: ServerResponse, body: unknown, status: number) {
  if (response.headersSent) return;
  response.statusCode = status;
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.end(JSON.stringify(body));
}
