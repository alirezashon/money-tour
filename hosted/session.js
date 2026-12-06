const storageKey = 'money-tour.trial.session';
const hash = new URLSearchParams(location.hash.slice(1));
const query = new URLSearchParams(location.search);
export const persian = query.get('lang') === 'fa';
let session;
try { session = JSON.parse(sessionStorage.getItem(storageKey)); } catch { /* New tab. */ }

function save(data) {
  session = data?.access_token ? {
    access_token: data.access_token, refresh_token: data.refresh_token,
    expires: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  } : null;
  if (session) sessionStorage.setItem(storageKey,JSON.stringify(session));
  else sessionStorage.removeItem(storageKey);
}
if (hash.has('access_token') || hash.has('error')) {
  history.replaceState(null,'',location.pathname + location.search);
  if (hash.has('access_token')) save(Object.fromEntries(hash));
}
export function signedIn() { return Boolean(session?.access_token); }
export async function signOut() {
  const token = session?.access_token;
  save(null);
  if (token) await request('/auth/v1/logout',{},token).catch(() => {});
}
async function request(path, data, token) {
  const response = await fetch(TRIAL_ENDPOINT + path, {
    method: 'POST', headers: { apikey: TRIAL_ANON_KEY, Authorization: 'Bearer ' + (token || TRIAL_ANON_KEY), 'Content-Type':'application/json' },
    body: JSON.stringify(data), signal: AbortSignal.timeout(25000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(typeof result.error === 'string' ? result.error : 'request_failed');
  return result;
}
export function sendCode(email) {
  return request('/auth/v1/otp?redirect_to='+encodeURIComponent(location.origin+location.pathname+(persian?'?lang=fa':'')),{email,create_user:true});
}
export async function verifyCode(email,token) { save(await request('/auth/v1/verify',{email,token,type:'email'})); }
let refreshing;
export async function action(name, values = {}) {
  if (!signedIn()) throw Error('sign_in');
  if (session.expires < Date.now()+30000) {
    refreshing ??= request('/auth/v1/token?grant_type=refresh_token',{ refresh_token:session.refresh_token })
      .then(save).catch(async () => { save(null); throw Error('sign_in'); }).finally(() => { refreshing = null; });
    await refreshing;
  }
  try { return await request('/functions/v1/trial',{action:name,...values},session.access_token); }
  catch (e) { if (e.message === 'sign_in' || e.message === 'verify_email') save(null); throw e; }
}
