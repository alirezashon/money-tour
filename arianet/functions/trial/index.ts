import { canonicalTx, planPrices, quoteAmount, services, wallets } from './catalog.js';

const env = (key: string) => Deno.env.get(key) || '';
const origin = env('ARIANET_BAAS_URL');
const adminKey = env('ARIANET_BAAS_SERVICE_ROLE_KEY');
const bucket = '/storage/v1/object/check-results';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const orderFields = 'id,plan,asset,network,wallet,amount,created_at,quote_until,state,tx,submitted_at,access_until';

class TrialError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const fail = (status: number, message: string): never => { throw new TrialError(status, message); };
function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function backend(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(origin + path, {
    method, headers: { apikey: adminKey, Authorization: 'Bearer ' + adminKey, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(8000),
  });
  const raw = await response.text();
  if (!response.ok) {
    let error;
    try { error = JSON.parse(raw); } catch { /* Gateways can return HTML. */ }
    if (error?.code === '23505') fail(409, 'conflict');
    if (['quota','order_closed','active_plan','order_missing'].includes(error?.message))
      fail(error.message === 'quota' ? 429 : 409, error.message);
    fail(503, 'storage_unavailable');
  }
  return raw ? JSON.parse(raw) : null;
}
const table = (name: string, query: string, method = 'GET', body?: unknown) =>
  backend('/rest/v1/trial_' + name + '?' + query, method, body);
const rpc = (name: string, fields: object) => backend('/rest/v1/rpc/trial_' + name, 'POST', fields);
async function singleRow(name: string, fields: object) {
  const result = await rpc(name, fields);
  const row = Array.isArray(result) ? result[0] : result;
  if (!row?.id) fail(503, 'storage_unavailable');
  return row;
}
const filePath = (row: { member: string; id: string }) => row.member + '/' + row.id + '.json';

async function auth(request: Request) {
  const token = request.headers.get('Authorization');
  if (!token?.startsWith('Bearer ')) fail(401, 'sign_in');
  const res = await fetch(origin + '/auth/v1/user', {
    headers: { apikey: env('ARIANET_BAAS_ANON_KEY'), Authorization: token! },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) fail(401, 'sign_in');
  const user = await res.json();
  if (!uuid.test(user.id) || !user.email || !user.email_confirmed_at) fail(401, 'verify_email');
  return user;
}

function checkoutReady() {
  const mail = env('MT_MAIL_API_KEY') && env('MT_MAIL_FROM');
  const channelReady = formAlertReady() ? env('MT_FORM_ALERT_LIVE') === 'true' : Boolean(mail || baleReady());
  return uuid.test(env('MT_OWNER_ID')) && channelReady;
}

function formAlertReady() {
  return Boolean(env('MT_FORM_ALERT_KEY').trim());
}

async function notifyForm(orderId?: string) {
  const response = await fetch('https://api.form-alert.com/v1/submit', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6000),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      access_key: env('MT_FORM_ALERT_KEY').trim(),
      subject: orderId ? 'Money Tour | Payment awaiting review' : 'Money Tour | Order notification test',
      tracking: orderId,
      message: orderId ? 'A customer submitted a transaction for review. Open your signed-in dashboard.'
        : 'Your order notification channel is connected. This message is a delivery test. No order or payment was created.',
      dashboard: 'https://money-tour.site.arianet.app/',
    }),
  });
  const result = await response.json().catch(() => null);
  if (response.ok && result?.success === true) return true;
  // Only the maintenance test returns these codes. Never echo provider text or keys.
  const reason = String(result?.body?.message ?? result?.message ?? '');
  if (/access.?key|api.?key|invalid key/i.test(reason)) fail(502, 'notice_key_rejected');
  if (/origin|referer|referrer|domain/i.test(reason)) fail(502, 'notice_origin_rejected');
  if (/captcha|spam/i.test(reason)) fail(502, 'notice_spam_filter');
  fail(502, 'notice_provider_' + response.status);
}

function baleReady() {
  return Boolean(env('MT_BALE_BOT_TOKEN')) && /^[1-9]\d*$/.test(env('MT_BALE_CHAT_ID'));
}

async function notifyBale(orderId: string) {
  const response = await fetch('https://tapi.bale.ai/bot' + env('MT_BALE_BOT_TOKEN') + '/sendMessage', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: env('MT_BALE_CHAT_ID'),
      text: 'مانی‌تور | یک پرداخت در انتظار بررسی است.\nکد پیگیری: ' + orderId +
        '\nبرای مشاهده و تصمیم‌گیری وارد پنل مدیر شوید.\nhttps://money-tour.site.arianet.app/?lang=fa',
    }),
  });
  return response.ok && (await response.json()).ok === true;
}

async function notify() {
  const key = env('MT_MAIL_API_KEY');
  const owner = env('MT_OWNER_ID');
  if (!checkoutReady()) return;
  const orders = await rpc('claim_notices', {});
  if (!orders.length) return;
  const account = await backend('/auth/v1/admin/users/' + owner);
  if (!account.email_confirmed_at || !account.email) return;
  for (const order of orders) {
    try {
      if (formAlertReady() || baleReady()) {
        const delivered = formAlertReady() ? await notifyForm(order.id) : await notifyBale(order.id);
        if (delivered)
          await table('orders', 'id=eq.' + order.id, 'PATCH', { notice_sent: new Date().toISOString() });
        continue;
      }
      const response = await fetch('https://api.maileronline.com/v4/emails/transactional', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Auth-Token': key },
        body: JSON.stringify({ Recipients: { To: [account.email] }, Content: {
          From: env('MT_MAIL_FROM'), Subject: 'Money Tour | Payment review ' + order.id,
          Body: [{ ContentType: 'PlainText', Charset: 'utf-8', Content:
            'Tracking ID: ' + order.id + '\nPlan: ' + order.plan + '\nExpected: ' + order.amount + ' ' + order.asset +
            ' on ' + order.network + '\nTransaction: ' + order.tx +
            '\nReview in your signed-in owner dashboard: https://alirezashon.github.io/money-tour/demo/' }],
        }}),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok && (await response.json()).TransactionID)
        await table('orders', 'id=eq.' + order.id, 'PATCH', { notice_sent: new Date().toISOString() });
    } catch { /* The leased outbox entry will become available for retry. */ }
  }
}

async function cleanup() {
  const now = new Date().toISOString();
  const expired = await table('checks', 'select=id,member&expires_at=lte.' + now + '&order=expires_at&limit=200');
  if (expired.length) {
    await backend(bucket, 'DELETE', { prefixes: expired.map(filePath) });
    await table('checks', 'id=in.(' + expired.map((row: {id:string}) => row.id).join(',') + ')', 'DELETE');
  }
  await table('orders', 'state=eq.quoted&quote_until=lte.' + now, 'PATCH', { state: 'expired' });
  await notify();
}

Deno.serve(async request => {
  try {
    if (request.method !== 'POST') return reply({ error: 'method' }, 405);
    if (!adminKey) fail(503, 'setup');
    const reader = request.body?.getReader();
    if (!reader) fail(400, 'invalid');
    let raw = '';
    let bytes = 0;
    const decoder = new TextDecoder();
    while (true) {
      const chunk = await reader!.read();
      if (chunk.done) break;
      bytes += chunk.value.length;
      if (bytes > 2048) { await reader!.cancel(); fail(413, 'invalid'); }
      raw += decoder.decode(chunk.value, { stream: true });
    }
    let body;
    try { body = JSON.parse(raw + decoder.decode()); } catch { fail(400, 'invalid'); }
    if (!body || typeof body !== 'object') fail(400, 'invalid');
    if (body.action === 'maintenance' || body.action === 'test_order_email') {
      if (!env('MT_CRON_KEY') || request.headers.get('X-Maintenance-Key') !== env('MT_CRON_KEY')) fail(403, 'forbidden');
      if (body.action === 'test_order_email') {
        if (!formAlertReady()) fail(503, 'notice_key_missing');
        await notifyForm();
        return reply({ ok: true });
      }
      await cleanup();
      return reply({ ok: true });
    }
    const user = await auth(request);
    const mine = 'member=eq.' + user.id;
    const now = new Date().toISOString();
    const owner = user.id === env('MT_OWNER_ID');
    if (body.action === 'dashboard') {
      const [checks, orders, queue] = await Promise.all([
        table('checks', mine + '&ready=is.true&expires_at=gt.' + now + '&select=id,service,status,latency,created_at,expires_at&order=created_at.desc&limit=100'),
        table('orders', mine + '&select=' + orderFields + '&order=created_at.desc&limit=30'),
        owner ? table('orders', 'state=eq.review&select=' + orderFields + '&order=submitted_at&limit=50') : [],
      ]);
      return reply({ checks, orders, queue, owner, checkout: checkoutReady() });
    }
    if (body.action === 'check') {
      if (!Object.hasOwn(services,body.service)) fail(400, 'invalid');
      const target = services[body.service as keyof typeof services];
      const row = await singleRow('reserve', { p_member: user.id, p_service: body.service });
      const started = performance.now();
      let status = 0;
      try {
        const response = await fetch(target, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(5000) });
        status = response.status;
      } catch { /* Zero records a transport failure or timeout. */ }
      const latency = Math.round(performance.now() - started);
      const report = { service: body.service, url: target, status, latency, checkedAt: row.created_at, expiresAt: row.expires_at };
      await backend(bucket + '/' + filePath(row), 'POST', report);
      await table('checks', 'id=eq.' + row.id, 'PATCH', { status, latency, ready: true });
      return reply(report);
    }
    if (body.action === 'report' && uuid.test(body.id)) {
      const [row] = await table('checks', mine + '&id=eq.' + body.id + '&ready=is.true&expires_at=gt.' + now + '&select=id,member');
      if (!row) fail(404, 'report_missing');
      return reply(await backend(bucket + '/' + filePath(row)));
    }
    if (body.action === 'quote') {
      if (!checkoutReady()) fail(503, 'checkout_closed');
      if (!Object.hasOwn(wallets,body.asset) || !Object.hasOwn(planPrices,body.plan)) fail(400, 'invalid');
      const wallet = wallets[body.asset as keyof typeof wallets];
      let amount;
      try { amount = await quoteAmount(body.plan, wallet); } catch { fail(503,'rate_unavailable'); }
      const order = await singleRow('quote',{p_member:user.id,p_plan:body.plan,p_asset:wallet.symbol,p_network:wallet.network,p_wallet:wallet.address,p_amount:amount});
      return reply({ id: order.id });
    }
    if (body.action === 'receipt' && uuid.test(body.id)) {
      const [order] = await table('orders',mine + '&id=eq.' + body.id + '&select=network');
      if (!order) fail(404,'order_missing');
      const tx = canonicalTx(order.network,body.tx);
      if (!tx) fail(400,'invalid_tx');
      await rpc('receipt',{p_member:user.id,p_id:body.id,p_tx:tx});
      await notify().catch(() => {});
      return reply({ tracking: body.id });
    }
    if (body.action === 'decide' && uuid.test(body.id) && typeof body.approve === 'boolean') {
      if (!owner) fail(403, 'forbidden');
      await rpc('decide',{p_id:body.id,p_approve:body.approve});
      return reply({ ok: true });
    }
    return reply({ error: 'invalid' }, 400);
  } catch (error) {
    return error instanceof TrialError ? reply({ error: error.message }, error.status) : reply({ error: 'unavailable' }, 503);
  }
});
