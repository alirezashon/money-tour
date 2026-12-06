import Link from 'next/link';
import '../showcase.css';

const launchUrl = 'https://codespaces.new/alirezashon/money-tour?quickstart=1';
const trialUrl = process.env.MONEY_TOUR_TRIAL_URL;
const base = process.env.NEXT_PUBLIC_BASE_PATH || '';

export default function DemoGuide({ persian = false }) {
  return <main className="home demo-guide" lang={persian ? 'fa' : 'en'} dir={persian ? 'rtl' : 'ltr'}>
    <section className="demo-intro"><div>
      <h1>{persian ? 'مانی‌تور را آنلاین امتحان کنید' : 'Try Money Tour online'}</h1>
      <p>{persian ? 'سلامت سایت مستندات، نقشهٔ سایت و پکیج منتشرشده را از مرورگر بررسی کنید. دموی ایمیلی روزانه پنج بررسی دارد و گزارش هر بررسی ۲۴ ساعت می‌ماند.' : 'Check the documentation site, sitemap and published package from your browser. The email trial includes five checks per day and keeps each report for 24 hours.'}</p>
      <div className="actions">{trialUrl
        ? <a className="button" href={new URL(persian ? '?lang=fa' : '?lang=en', trialUrl).href}>{persian ? 'ورود با ایمیل' : 'Continue with email'}</a>
        : <p>{persian ? 'ورود ایمیلی در حال راه‌اندازی است.' : 'Email sign-in is being set up.'}</p>}
        <Link href={persian ? '/demo' : '/fa/demo'} lang={persian ? 'en' : 'fa'}>{persian ? 'English' : 'فارسی'}</Link>
        <Link href={persian ? '/fa/plans' : '/plans'}>{persian ? 'مقایسهٔ پلن‌ها و زمان نگهداری' : 'Compare plans and report retention'}</Link>
      </div></div>
      <figure className="demo-preview"><figcaption>{persian ? 'بررسی‌های زنده در داشبورد کامل' : 'Live checks in the full dashboard'}</figcaption><img src={base+'/screens/live.webp'} alt={persian ? 'زمان و نتیجهٔ بررسی سرویس‌ها' : 'Service check results and response times'} width="1440" height="980"/></figure>
    </section>
    <details><summary>{persian ? 'دموی کامل برای توسعه‌دهنده‌ها در گیت‌هاب' : 'Full developer demo on GitHub'}</summary>
    <p>{persian ? 'یک فضای شخصی در گیت‌هاب باز کنید تا داشبورد کامل را امتحان کنید.' : 'Open a personal Codespace to try the full monitoring dashboard.'} <a href={launchUrl}>{persian ? 'اجرای دمو در گیت‌هاب' : 'Open the Codespace'}</a></p>
    <ol>
      <li>{persian ? 'در گیت‌هاب فضای شخصی را بسازید یا فضای قبلی را باز کنید. راه‌اندازی بار اول چند دقیقه طول می‌کشد.' : 'Create a Codespace or resume yours. The first launch takes a few minutes while GitHub prepares the workspace.'}</li>
      <li>{persian ? 'اگر داشبورد خودکار باز نشد، در زبانهٔ Ports کنار Money Tour dashboard روی Open in Browser بزنید. درگاه ۴۳۱۰ را روی Private نگه دارید تا فقط حساب خودتان دسترسی داشته باشد.' : 'If the dashboard does not open automatically, go to Ports and choose Open in Browser next to Money Tour dashboard. Keep port 4310 private so only your GitHub account can open it.'}</li>
      <li>{persian ? 'در Configured monitors، پایش Money Tour documentation را باز کنید و Check now را بزنید. زمان پاسخ را در Live monitoring feed و نتیجه را در Logs ببینید.' : 'In Configured monitors, choose Check now on the Money Tour documentation monitor. Compare its response time in the live feed with the event recorded in Logs.'}</li>
    </ol>
    <p>{persian ? 'زمان اجرا و فضای ذخیره‌سازی از سهمیهٔ Codespaces حساب خودتان مصرف می‌شود. برای پایان جلسه، فضای کاری را متوقف کنید. با توقف، پایش هم متوقف می‌شود و داده‌ها برای جلسهٔ بعد می‌مانند.' : 'Runtime and storage count toward your GitHub Codespaces allowance. Stop the workspace when you finish. Checks pause while it is stopped, and your data stays there until you delete the workspace.'} <a href="https://github.com/codespaces">{persian ? 'مدیریت فضاهای شخصی' : 'Manage your codespaces'}</a></p>
    </details>
  </main>;
}
