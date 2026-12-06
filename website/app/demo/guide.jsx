import Link from 'next/link';

const launchUrl = 'https://codespaces.new/alirezashon/money-tour?quickstart=1';

export default function DemoGuide({ persian = false }) {
  return <main className="home demo-guide" lang={persian ? 'fa' : 'en'} dir={persian ? 'rtl' : 'ltr'}>
    <h1>{persian ? 'مانی‌تور را آنلاین امتحان کنید' : 'Try Money Tour online'}</h1>
    <p>{persian ? 'با حساب گیت‌هاب وارد شوید تا داشبورد و مانیتورهای خودتان را در مرورگر اجرا کنید. همه‌چیز در فضای شخصی شما نصب و اجرا می‌شود.' : 'Sign in with GitHub to run the dashboard in your browser. GitHub installs Money Tour in your own Codespace, where your monitors and logs stay private.'}</p>
    <div className="actions"><a className="button" href={launchUrl}>{persian ? 'ورود با گیت‌هاب و اجرای دمو' : 'Open demo with GitHub'}</a><Link href={persian ? '/demo' : '/fa/demo'} lang={persian ? 'en' : 'fa'}>{persian ? 'English' : 'فارسی'}</Link></div>
    <h2>{persian ? 'اولین پایش را اجرا کنید' : 'Run your first check'}</h2>
    <ol>
      <li>{persian ? 'در گیت‌هاب فضای شخصی را بسازید یا فضای قبلی را باز کنید. راه‌اندازی بار اول چند دقیقه طول می‌کشد.' : 'Create a Codespace or resume yours. The first launch takes a few minutes while GitHub prepares the workspace.'}</li>
      <li>{persian ? 'اگر داشبورد خودکار باز نشد، در زبانهٔ Ports کنار Money Tour dashboard روی Open in Browser بزنید. درگاه ۴۳۱۰ را روی Private نگه دارید تا فقط حساب خودتان دسترسی داشته باشد.' : 'If the dashboard does not open automatically, go to Ports and choose Open in Browser next to Money Tour dashboard. Keep port 4310 private so only your GitHub account can open it.'}</li>
      <li>{persian ? 'در Configured monitors، پایش Money Tour documentation را باز کنید و Check now را بزنید. زمان پاسخ را در Live monitoring feed و نتیجه را در Logs ببینید.' : 'In Configured monitors, choose Check now on the Money Tour documentation monitor. Compare its response time in the live feed with the event recorded in Logs.'}</li>
    </ol>
    <p>{persian ? 'زمان اجرا و فضای ذخیره‌سازی از سهمیهٔ Codespaces حساب خودتان مصرف می‌شود. برای پایان جلسه، فضای کاری را متوقف کنید. با توقف، پایش هم متوقف می‌شود و داده‌ها برای جلسهٔ بعد می‌مانند.' : 'Runtime and storage count toward your GitHub Codespaces allowance. Stop the workspace when you finish. Checks pause while it is stopped, and your data stays there until you delete the workspace.'} <a href="https://github.com/codespaces">{persian ? 'مدیریت فضاهای شخصی' : 'Manage your codespaces'}</a></p>
  </main>;
}
