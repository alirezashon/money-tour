import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { action, persian, sendCode, signedIn, signOut, verifyCode } from './session';
import { wallets, planPrices } from '../arianet/functions/trial/catalog';
import { orderReviewTime } from './payment-copy';

const t = (en,fa) => persian ? fa : en;
document.documentElement.lang = t('en','fa');
document.documentElement.dir = t('ltr','rtl');
const services = { docs:t('Documentation site','سایت مستندات'), sitemap:t('Site map','نقشهٔ سایت'), package:t('Published npm package','پکیج منتشرشده در npm') };
const plans = { week:t('7-day history','تاریخچهٔ ۷ روزه'), month:t('30-day history','تاریخچهٔ ۳۰ روزه') };
const states = { quoted:t('Awaiting transfer','در انتظار انتقال'),review:t('Awaiting owner review','در انتظار تأیید مدیر'),approved:t('Approved','تأیید شد'),rejected:t('Declined','رد شد'),expired:t('Quote expired','مهلت پرداخت تمام شد') };
const messages = {
  sign_in:t('Sign in again to continue.','برای ادامه دوباره وارد شوید.'),
  quota:t('You have reached today’s limit. Try again after 00:00 UTC.','سقف امروز پر شده است. پس از ساعت ۰۰:۰۰ به وقت UTC دوباره امتحان کنید.'),
  conflict:t('This payment is already claimed or the quote amount is in use. Refresh your orders.','این تراکنش قبلاً ثبت شده یا مبلغ فاکتور در حال استفاده است. سفارش‌ها را تازه کنید.'),
  rate_unavailable:t('The exchange rate is unavailable. Try USDT or return later.','نرخ تبدیل در دسترس نیست. تتر را انتخاب کنید یا بعداً برگردید.'),
  invalid_tx:t('Enter the transaction hash for the network shown on this invoice.','شناسهٔ تراکنش شبکهٔ درج‌شده در همین فاکتور را وارد کنید.'),
  active_plan:t('You already have an active plan.','پلن شما هنوز فعال است.'),
  order_closed:t('This invoice is closed. Refresh your orders.','این فاکتور بسته شده است. سفارش‌ها را تازه کنید.'),
  otp_expired:t('That code has expired. Request a new email.','کد منقضی شده است. ایمیل تازه درخواست کنید.'),
};
const date = value => new Date(value).toLocaleString(persian?'fa-IR':'en');

function App() {
  const [data,setData] = useState(null);
  const [activity,setActivity] = useState('');
  const [restoring,setRestoring] = useState(signedIn);
  const inFlight = useRef(false);
  const busy = Boolean(activity) || restoring;
  const [notice,setNotice] = useState('');
  const [email,setEmail] = useState('');
  const [sent,setSent] = useState(false);
  const [code,setCode] = useState('');
  const [plan,setPlan] = useState('week');
  const [asset,setAsset] = useState('usdt');
  const [service,setService] = useState('docs');
  const refresh = async () => setData(await action('dashboard'));
  const loadingWorkspace = t('Loading your workspace…','در حال بارگذاری فضای شما…');
  async function perform(label,work) {
    if (inFlight.current) return;
    inFlight.current = true;
    setActivity(label); setNotice('');
    try { await work(); }
    catch (error) {
      if (!signedIn()) setData(null);
      setNotice(messages[error.message] || t('The request could not be completed. Please try again.','درخواست کامل نشد. دوباره امتحان کنید.'));
    } finally { inFlight.current = false; setActivity(''); setRestoring(false); }
  }
  useEffect(() => { if (signedIn()) perform(loadingWorkspace,refresh); }, []);
  async function download(id) {
    const report = await action('report',{id});
    const url = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    const link=document.createElement('a'); link.href=url; link.download='money-tour-'+id+'.json'; link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function receipt(event,id) {
    event.preventDefault();
    const tx = new FormData(event.currentTarget).get('tx');
    await perform(t('Submitting your transaction…','در حال ثبت تراکنش…'),async () => {
      const result=await action('receipt',{id,tx});
      setNotice(t('Your tracking ID is ','کد پیگیری شما ')+result.tracking);
      await refresh();
    });
  }
  const active = data?.orders.find(o=>o.state==='approved' && Date.parse(o.access_until)>Date.now());
  const pending = data?.orders.some(o=>o.state==='review' || (o.state==='quoted' && Date.parse(o.quote_until)>Date.now()));
  return <>
    <header className="mast"><a href={'https://alirezashon.github.io/money-tour/'+t('','fa/')}><img src="./favicon.png" width="32" height="32" alt=""/>Money Tour</a>
      <a href={persian?'?lang=en':'?lang=fa'}>{t('فارسی','English')}</a></header>
    <h1>{t('Browser trial','آزمایش مانی‌تور')}</h1>
    <p>{t('Check three Money Tour services on demand. The free workspace includes five checks each UTC day and keeps each report for 24 hours.','سه سرویس مانی‌تور را هر وقت خواستید بررسی کنید. در پلن رایگان روزانه پنج بررسی دارید و هر گزارش ۲۴ ساعت نگهداری می‌شود. مبنای روز، ساعت UTC است.')}</p>
    <p role="status" className={'notice'+(busy?' working':'')}>{activity || (restoring ? loadingWorkspace : notice)}</p>
    {!data && signedIn() ? <section aria-busy={busy}>
      <h2>{t('Your workspace','فضای کار شما')}</h2>
      {busy ? <div className="workspace-placeholder" aria-hidden="true"><i/><i/><i/></div> :
        <button onClick={()=>perform(loadingWorkspace,refresh)}>{t('Retry workspace','اتصال دوباره')}</button>}
    </section> : !data ? <section><h2>{t('Sign in with email','ورود با ایمیل')}</h2>
      <form onSubmit={e=>{ e.preventDefault(); perform(t('Sending your sign-in email…','در حال ارسال ایمیل ورود…'),async()=>{await sendCode(email);setSent(true);setNotice(t('Open the sign-in link in your email, or enter the code if one is included.','لینک ورود داخل ایمیل را باز کنید. اگر کد دریافت کردید، آن را اینجا وارد کنید.'));}); }}>
        <label>{t('Email address','ایمیل')}<input type="email" dir="ltr" autoComplete="email" value={email} required onChange={e=>{setEmail(e.target.value);setSent(false);}}/></label>
        <button disabled={busy}>{sent?t('Resend email','ارسال دوباره'):t('Email me a sign-in link','ارسال لینک ورود')}</button>
      </form>
      {sent && <form onSubmit={e=>{e.preventDefault();perform(t('Verifying your code…','در حال تأیید کد ورود…'),async()=>{await verifyCode(email,code);await refresh();});}}>
        <label>{t('Email code','کد ایمیل')}<input autoComplete="one-time-code" dir="ltr" inputMode="numeric" required value={code} onChange={e=>setCode(e.target.value)}/></label>
        <button disabled={busy}>{t('Verify code','تأیید کد')}</button></form>}
    </section> : <>
      <section><div className="row"><h2>{active ? plans[active.plan] : t('Free workspace','فضای رایگان')}</h2><button disabled={busy} className="quiet" onClick={()=>perform(t('Signing out…','در حال خروج…'),async()=>{await signOut(); setData(null);setSent(false);setCode('');})}>{t('Sign out','خروج')}</button></div>
        {active && <p>{t('Access until ','فعال تا ')}{date(active.access_until)}</p>}
        <form onSubmit={e=>{e.preventDefault();perform(t('Checking the service…','در حال بررسی سرویس…'),async()=>{await action('check',{service});await refresh();});}}>
          <label>{t('Service','سرویس')}<select value={service} onChange={e=>setService(e.target.value)}>{Object.entries(services).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <button disabled={busy}>{t('Run check','اجرای بررسی')}</button></form>
        <h3>{t('Recent results','نتایج اخیر')}</h3>
        {!data.checks.length && <p>{t('Run your first check to see its response time.','اولین بررسی را اجرا کنید تا زمان پاسخ را ببینید.')}</p>}
        {data.checks.map(c=><div className="entry" key={c.id}><strong>{services[c.service]}</strong><span dir="ltr">{c.status ? 'HTTP '+c.status : t('No response','بدون پاسخ')} · {c.latency} ms</span><small>{date(c.created_at)}</small><button className="quiet" disabled={busy} onClick={()=>perform(t('Preparing your report…','در حال آماده‌سازی گزارش…'),()=>download(c.id))}>{t('Download report','دریافت گزارش')}</button></div>)}
      </section>
      <section><h2>{t('Keep reports longer','نگهداری طولانی‌تر گزارش‌ها')}</h2>
        <p>{t('Each purchase covers 30 days. New reports use your plan’s retention from approval onward. Network fees are separate.','هر خرید برای ۳۰ روز است. پس از تأیید، گزارش‌های جدید با مدت نگهداری پلن ذخیره می‌شوند. کارمزد شبکه جداست.')}</p>
        <div className="tiers">{Object.entries(plans).map(([k,v])=><article key={k}><strong>{v}</strong><b dir="ltr">{planPrices[k]} USDT</b><span>{(k==='week'?20:50)+' '+t('checks per day','بررسی در روز')}</span></article>)}</div>
        {!data.checkout && <p>{t('Checkout will open after the owner configures payment review.','پس از راه‌اندازی تأیید پرداخت توسط مدیر، خرید باز می‌شود.')}</p>}
        {data.checkout && !active && !pending && <p>{t(orderReviewTime.en, orderReviewTime.fa)}</p>}
        {data.checkout && !active && !pending && <form onSubmit={e=>{e.preventDefault();perform(t('Creating your invoice…','در حال ساخت فاکتور…'),async()=>{await action('quote',{plan,asset});await refresh();});}}>
          <label>{t('Plan','پلن')}<select value={plan} onChange={e=>setPlan(e.target.value)}>{Object.entries(plans).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <label>{t('Currency and network','ارز و شبکه')}<select dir="ltr" value={asset} onChange={e=>setAsset(e.target.value)}>{Object.entries(wallets).map(([k,v])=><option key={k} value={k}>{v.symbol} · {v.network}</option>)}</select></label>
          <button disabled={busy}>{t('Create invoice','ساخت فاکتور')}</button></form>}
      </section>
      <section><div className="row"><h2>{t('My orders','پیگیری سفارش‌ها')}</h2><button disabled={busy} className="quiet" onClick={()=>perform(t('Refreshing orders…','در حال تازه‌سازی سفارش‌ها…'),refresh)}>{t('Refresh','تازه‌سازی')}</button></div>
        {!data.orders.length && <p>{t('Your invoices and tracking IDs will appear here.','فاکتورها و کدهای پیگیری اینجا نمایش داده می‌شوند.')}</p>}
        {data.orders.map(o=>{
          const expired = Date.now() > Date.parse(o.quote_until);
          const payable = o.state==='quoted' && !expired;
          const canSubmit = ['quoted','expired'].includes(o.state) && Date.now() < Date.parse(o.quote_until)+86400000;
          return <article className="order" key={o.id}><h3>{plans[o.plan]} · {states[o.state==='quoted' && expired?'expired':o.state]}</h3>
            <small>{t('Tracking ID','کد پیگیری')}</small><code>{o.id}</code>
            {(canSubmit || o.state === 'review') && <p>{t(orderReviewTime.en, orderReviewTime.fa)}</p>}
            {payable && <><p>{t('Send this exact amount before the quote expires.','پیش از پایان مهلت، دقیقاً همین مبلغ را بفرستید.')}</p>
              <b dir="ltr">{o.amount} {o.asset} · {o.network}</b><code>{o.wallet}</code><small>{t('Pay by ','مهلت پرداخت ')}{date(o.quote_until)}</small></>}
            {canSubmit && <form onSubmit={e=>receipt(e,o.id)}><label>{t('Transaction ID after payment','شناسهٔ تراکنش پس از پرداخت')}<input name="tx" dir="ltr" required maxLength="80"/></label><button disabled={busy}>{t('Submit for review','ثبت برای تأیید')}</button></form>}
            {o.tx && <code>{o.tx}</code>}
          </article>;
        })}
      </section>
      {data.owner && <section><h2>{t('Payment review','تأیید پرداخت‌ها')}</h2><p>{t('Check the transfer on its network. Match the asset, destination, exact amount, and transfer time to the invoice before approving.','تراکنش را روی شبکه بررسی کنید. ارز، مقصد، مبلغ دقیق و زمان انتقال را با فاکتور تطبیق دهید.')}</p>
        {!data.queue.length && <p>{t('No payments await review.','پرداختی در انتظار تأیید نیست.')}</p>}
        {data.queue.map(o=><article className="order" key={o.id}><strong>{plans[o.plan]} · <bdi>{o.amount} {o.asset} · {o.network}</bdi></strong><code>{o.id}</code><code>{o.wallet}</code><code>{o.tx}</code><small>{date(o.created_at)} – {date(o.quote_until)}</small>
          <div className="row">{[true,false].map(approve=><button key={String(approve)} disabled={busy} onClick={()=>perform(t('Saving the review…','در حال ثبت نتیجهٔ بررسی…'),async()=>{await action('decide',{id:o.id,approve});await refresh();})}>{approve?t('Approve payment','تأیید پرداخت'):t('Decline','رد درخواست')}</button>)}</div></article>)}
      </section>}
    </>}
  </>;
}
createRoot(document.getElementById('root')).render(<App/>);
