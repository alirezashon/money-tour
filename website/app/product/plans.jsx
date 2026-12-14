import Link from 'next/link';
import './plans.css';

export default function Plans({ fa }) {
  return <section className="setup-note"><div><h2>{fa ? 'پایش آنلاین در پایه‌شو' : 'Online monitoring on Payesho'}</h2>
    <p>{fa ? 'برای آشنایی با پایش آنلاین و مشاهدهٔ امکانات، به پایه‌شو بروید. پکیج متن‌باز مانی‌تور هم برای نصب روی سرور خودتان در دسترس است.' : 'Visit Payesho to explore online monitoring. The open-source Money Tour package is also available to install on your own server.'}</p></div>
    <div className="setup-links"><a href="https://payesho.ir/">{fa ? 'رفتن به پایه‌شو' : 'Visit Payesho'}</a>
    <Link href={fa ? '/docs/start-fa' : '/docs/start'}>{fa ? 'راهنمای نصب مانی‌تور' : 'Install Money Tour'}</Link></div>
  </section>;
}
