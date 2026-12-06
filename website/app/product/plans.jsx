import Link from 'next/link';
import { workspaceUrl } from '../workspace-url';
import { orderReviewTime } from './payment-copy';
import './plans.css';

const tiers = [
  { id: 'free', price: 0, checks: 5, days: 1,
    en: ['One shift', 'Run a check now and keep its report through tomorrow.', 'Start a free check'],
    fa: ['یک شیفت', 'همین حالا بررسی کن و گزارش را تا فردا در دسترس داشته باش.', 'شروع بررسی رایگان'] },
  { id: 'week', price: 2, checks: 20, days: 7,
    en: ['Shift handover', 'Keep a week of results for the next person on call.', 'Choose 7-day history'],
    fa: ['تحویل شیفت', 'نتایج یک هفته را برای همکار شیفت بعد نگه دار.', 'انتخاب تاریخچهٔ ۷ روزه'] },
  { id: 'month', price: 5, checks: 50, days: 30,
    en: ['Monthly review', 'Revisit the original reports when you write the month’s incident review.', 'Choose 30-day history'],
    fa: ['مرور ماهانه', 'موقع نوشتن گزارش رخدادهای ماه، به نتیجهٔ اصلی هر بررسی برگرد.', 'انتخاب تاریخچهٔ ۳۰ روزه'] },
];

export default function Plans({fa}) {
  const n = value => value.toLocaleString(fa ? 'fa-IR' : 'en');
  return <>
    <section className="archive-plans"><h2>{fa ? 'گزارش این شیفت را تا کی لازم داری؟' : 'How long will you need this shift’s reports?'}</h2>
      <p>{fa ? 'بررسی‌ها روی زیرساخت مانی‌تور و به درخواست تو اجرا می‌شوند. هر سه پلن همان سه مقصد را بررسی می‌کنند؛ سایت مستندات، نقشهٔ سایت و پکیج منتشرشده در npm. قیمت‌ها برای تعداد بررسی و فضای نگهداری گزارش است.' : 'We run checks on our infrastructure when you request them. All three plans check the same endpoints: our docs site, sitemap and published npm package. Paid plans cover more daily checks and storage for your reports.'}</p>
      <div className="archive-shelf">{tiers.map(tier => {
        const [title, description, action] = fa ? tier.fa : tier.en;
        return <a key={tier.id} href={workspaceUrl(fa,tier.id)} className={'archive-card card-'+tier.id}>
          <div className="archive-heading"><span aria-hidden="true" className="archive-mark"><i/><i/><i/></span><h3>{title}</h3></div>
          <p>{description}</p>
          <div className="archive-price"><strong>{tier.price ? <bdi>{n(tier.price)} USDT</bdi> : (fa ? 'رایگان' : 'Free')}</strong>
            <small>{tier.price ? (fa ? 'معادل این مبلغ برای ۳۰ روز دسترسی' : 'equivalent per 30 days of access') : (fa ? 'ورود با ایمیل، بدون پرداخت' : 'Email sign-in, no payment')}</small></div>
          <dl><div><dt>{fa ? 'بررسی روزانه' : 'Checks per UTC day'}</dt><dd>{n(tier.checks)}</dd></div>
            <div><dt>{fa ? 'نگهداری هر گزارش' : 'History per report'}</dt><dd>{tier.days === 1 ? (fa ? '۲۴ ساعت' : '24 hours') : n(tier.days)+(fa ? ' روز' : ' days')}</dd></div></dl>
          <span className="archive-action">{action}<span aria-hidden="true">{fa ? '←' : '→'}</span></span>
        </a>;
      })}</div>
      <p className="archive-note">{fa ? 'هر خرید یک پرداخت است. مدت دسترسی از زمان تأیید شروع می‌شود. پیش از انتقال، مبلغ دقیق و شبکهٔ ارز را روی فاکتور می‌بینی. ' : 'Each purchase is a single payment. Access starts on approval. Your invoice shows the exact amount and network before you transfer. '}{orderReviewTime[fa?'fa':'en']}</p>
    </section>
    <section className="setup-note"><div><h2>{fa ? 'سرویس‌های خودت را پایش می‌کنی؟' : 'Monitoring your own services?'}</h2>
      <p>{fa ? 'پکیج متن‌باز مانی‌تور رایگان است. روی سرور خودت نصبش کن، مقصدها را اضافه کن و زمان‌بندی و نگهداری داده را خودت تعیین کن. اگر برای پیکربندی یا میزبانی سرویس‌های خودت کمک می‌خواهی، پیش از خرید دربارهٔ نیازت بنویس.' : 'The open-source package is free. Install it on your server and choose your targets, schedules and retention. If you need help configuring checks or hosting your own endpoints, discuss the setup before buying a browser plan.'}</p></div>
      <div className="setup-links"><Link href={fa ? '/docs/start-fa' : '/docs/start'}>{fa ? 'راهنمای نصب رایگان' : 'Free installation guide'}</Link>
      <a href="https://www.linkedin.com/in/alirezakbari/">{fa ? 'گفت‌وگو دربارهٔ راه‌اندازی' : 'Ask about a setup'}</a></div>
    </section>
  </>;
}
