import Link from 'next/link';
import { notFound } from 'next/navigation';
import { pageMetadata, siteUrl, repoUrl } from '../seo';
import { sections, features, stages } from './catalog';
import NetworkRoadmap from './network-roadmap';
import { orderReviewTime } from '../../../hosted/payment-copy';
import './product.css';

export function metadataFor(section, lang) {
  if (!Object.hasOwn(sections, section)) notFound();
  const [title, description] = sections[section][lang];
  return pageMetadata((lang === 'fa' ? 'fa/' : '') + section + '/', title + (lang === 'fa' ? ' | مانی‌تور' : ' | Money Tour'), description, lang);
}

export function ProductLinks({ fa = false, current }) {
  const lang = fa ? 'fa' : 'en';
  const root = fa ? '/fa/' : '/';
  return <nav className="product-links" aria-label={fa ? 'راهنمای محصول' : 'Product guide'}>{Object.entries(sections).map(([slug, content]) =>
    <Link key={slug} href={root + slug} aria-current={current === slug ? 'page' : undefined}>{content[lang][0]}</Link>
  )}</nav>;
}

function Plans({ fa }) {
  const rows = fa ? [
    ['رایگان', '۵ بررسی', '۲۴ ساعت', 'رایگان'],
    ['تاریخچهٔ ۷ روزه', '۲۰ بررسی', '۷ روز', 'معادل ۲ تتر'],
    ['تاریخچهٔ ۳۰ روزه', '۵۰ بررسی', '۳۰ روز', 'معادل ۵ تتر'],
  ] : [
    ['Free trial', '5 checks', '24 hours', 'Free'],
    ['7-day history', '20 checks', '7 days', '2 USDT equivalent'],
    ['30-day history', '50 checks', '30 days', '5 USDT equivalent'],
  ];
  return <>
    <section><h2>{fa ? 'دموی مرورگر' : 'Browser trial'}</h2>
      <p>{fa ? 'با ایمیل وارد شوید و یکی از سه مقصد مانی‌تور را بررسی کنید؛ سایت مستندات، سایت‌مپ یا پکیج منتشرشده در npm. گزارش زمان پاسخ و وضعیت HTTP را می‌توانید خصوصی دانلود کنید.' : 'Sign in by email to check the Money Tour documentation site, sitemap or published npm package on demand. Download a private report with the response time and HTTP status.'}</p>
      <div className="plan-grid">{rows.map(([name, checks, retention, price]) => <article key={name}><h3>{name}</h3><p className="plan-price">{price}</p><dl>
        <dt>{fa ? 'سقف روزانه (UTC)' : 'Daily limit (UTC)'}</dt><dd>{checks}</dd>
        <dt>{fa ? 'نگهداری هر گزارش جدید' : 'History per new report'}</dt><dd>{retention}</dd>
        </dl></article>)}</div>
      <p>{orderReviewTime[fa ? 'fa' : 'en']} {fa ? 'با کد پیگیری در بخش سفارش‌ها، وضعیت را ببینید. دسترسی ۳۰ روزه پس از تأیید مدیر آغاز می‌شود. سهمیهٔ میزبان بین کاربران مشترک است.' : 'Use your tracking ID in My orders to follow the review. Your 30 days of access start on approval. Hosting capacity is shared.'}</p>
      <Link className="button" href={fa ? '/fa/demo' : '/demo'}>{fa ? 'آزمایش رایگان با ایمیل' : 'Try a free check'}</Link>
    </section>
    <section><h2>{fa ? 'نصب روی سرور خودتان' : 'Self-hosted package'}</h2><p>{fa ? 'پکیج متن‌باز با مجوز MIT رایگان است. مقصدها، زمان‌بندی بررسی، مسیر داده، نگهداری لاگ و دسترسی کاربران را خودتان تعیین می‌کنید. هزینهٔ زیرساخت با میزبان شماست.' : 'The MIT-licensed npm package is free. Choose your own targets, schedules, data directory, log retention and access policy. Your infrastructure covers the hosting cost.'}</p><Link href={fa ? '/docs/start-fa' : '/docs/start'}>{fa ? 'راهنمای نصب' : 'Install the package'}</Link></section>
  </>;
}

function Features({ fa }) {
  return <><div className="feature-grid">{features.map(([en, desc, title, detail, guide]) => <article key={en}><h2>{fa ? title : en}</h2><p>{fa ? detail : desc}</p><Link href={'/docs/' + (fa && guide === 'operations' ? 'operations-fa' : guide)}>{fa ? 'راهنمای فنی' : 'Read the guide'}</Link></article>)}</div>
    <section><h2>{fa ? 'بدون نصب امتحان کنید' : 'Try it without installing'}</h2><p>{fa ? 'دموی مرورگر روی سه مقصد مانی‌تور اجرا می‌شود. برای پایش مستمر سرویس‌های خودتان، پکیج را روی میزبان نصب کنید.' : 'The browser trial checks three Money Tour endpoints. Install the package in your app to monitor your own services continuously.'}</p><Link href={fa ? '/fa/demo' : '/demo'}>{fa ? 'باز کردن دمو' : 'Open the browser trial'}</Link></section></>;
}

function Roadmap({ fa }) {
  return <><p>{fa ? 'بازبینی در ۶ دسامبر ۲۰۲۶. این ترتیب پیشنهادی توسعه است و تاریخ انتشار به بازخورد اپراتورها و نتیجهٔ آزمایش‌ها بستگی دارد.' : 'Reviewed December 6, 2026. These are proposed priorities. Release timing depends on operator feedback and the results of each milestone.'}</p>
    <NetworkRoadmap fa={fa}/>
    <section><h2>{fa ? 'مسیر توسعهٔ نرم‌افزار' : 'Software milestones'}</h2>
      <ol className="stage-list">{stages.map(([en, body, test, title, detail, check, ref, url]) => {
        const [phase, name] = (fa ? title : en).split(' · ');
        return <li key={en}><small>{phase}</small><h3>{name}</h3><p>{fa ? detail : body}</p>
          <details><summary>{fa ? 'معیار پذیرش' : 'Acceptance check'}</summary><p>{fa ? check : test}</p></details><a href={url}>{ref}</a></li>;
      })}</ol></section>
    <section><h2>{fa ? 'مشارکت در اولویت‌بندی' : 'Help set the priorities'}</h2><p>{fa ? 'یک مشکل واقعی از شیفت خود، سیگنالی که برای تشخیص آن کم داشتید و روشی برای آزمودن راه‌حل پیشنهاد دهید.' : 'Describe an incident from your shift, the signal you needed and a way to test whether the feature would help.'}</p><div className="product-links"><a href={repoUrl+'/issues'}>{fa ? 'پیشنهاد در گیت‌هاب' : 'Discuss on GitHub'}</a><a href="https://web.dev/articles/vitals">Core Web Vitals</a><a href="https://opentelemetry.io/docs/concepts/signals/profiles/">OpenTelemetry Profiles</a></div></section>
  </>;
}

export function ProductPage({ section, lang }) {
  if (!Object.hasOwn(sections, section)) notFound();
  const fa = lang === 'fa';
  const [name, description] = sections[section][lang];
  const url = siteUrl((fa ? 'fa/' : '') + section + '/');
  const schema = { '@context': 'https://schema.org', '@type': 'WebPage', name, description, url, inLanguage: lang, about: { '@id': siteUrl() + '#software' } };
  return <main className="home product-page" lang={lang} dir={fa ? 'rtl' : 'ltr'}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />
    <header><ProductLinks fa={fa} current={section} /><h1>{name}</h1><p>{description}</p><Link href={(fa ? '/' : '/fa/') + section} hrefLang={fa ? 'en' : 'fa'}>{fa ? 'English' : 'فارسی'}</Link></header>
    {section === 'features' ? <Features fa={fa}/> : section === 'plans' ? <Plans fa={fa}/> : <Roadmap fa={fa}/>}
  </main>;
}
