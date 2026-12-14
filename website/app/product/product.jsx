import Link from 'next/link';
import { notFound } from 'next/navigation';
import { pageMetadata, siteUrl, repoUrl } from '../seo';
import { sections, features, stages } from './catalog';
import NetworkRoadmap from './network-roadmap';
import Plans from './plans';
import IncidentPreview from './incident-preview';
import { workspaceUrl } from '../workspace-url';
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

function Features({ fa }) {
  return <><div className="feature-grid">{features.map(([en, desc, title, detail, guide]) => <article key={en}><h2>{fa ? title : en}</h2><p>{fa ? detail : desc}</p><Link href={'/docs/' + (fa && guide === 'operations' ? 'operations-fa' : guide)}>{fa ? 'راهنمای فنی' : 'Read the guide'}</Link></article>)}</div>
    <section><h2>{fa ? 'بدون نصب امتحان کنید' : 'Try it without installing'}</h2><p>{fa ? 'برای آشنایی با فضای پایش آنلاین به پایه‌شو بروید. برای نصب مستقل، از راهنمای مانی‌تور استفاده کنید.' : 'Visit Payesho to explore online monitoring, or install Money Tour in your own app.'}</p><a href={workspaceUrl(fa)}>{fa ? 'باز کردن دمو' : 'Open the browser trial'}</a></section></>;
}

function Roadmap({ fa }) {
  const states = ['shipped', 'current', 'planned', 'planned', 'planned', 'research'];
  return <>
    <section className="roadmap-intro"><div><span className="roadmap-kicker">MONEY TOUR / BUILD IN THE OPEN</span><h2>{fa ? 'هر سیگنال، یک قدم جلوتر.' : 'Every signal. A step forward.'}</h2><p>{fa ? 'از تشخیص قطعی تا شناخت کیفیت سرویس. مسیر روشن، قابلیت‌های منتشرشده را نشان می‌دهد؛ ادامهٔ تیره‌تر، مسیر ساخت بعدی ماست.' : 'From detecting an outage to understanding service quality. The illuminated path is shipping today. The quieter path shows what we plan to build next.'}</p></div><div className="release-beacon"><span>LIVE RELEASE</span><strong>0.6.1</strong><small>{fa ? '۱۴ دسامبر ۲۰۲۶' : 'December 14, 2026'}</small></div></section>
    <div className="roadmap-legend"><span data-state="shipped">● {fa ? 'منتشرشده' : 'Shipped'}</span><span data-state="current">◉ {fa ? 'پایه منتشر شده؛ در حال تکمیل' : 'Foundation shipped · expanding'}</span><span>○ {fa ? 'برنامهٔ آینده' : 'Planned'}</span></div>
    <section className="roadmap-track" aria-label={fa ? 'مراحل توسعه' : 'Development milestones'}>
      <ol className="release-path">{stages.map(([en, body, test, title, detail, check, ref, url], index) => {
        const state = states[index];
        const [, name] = (fa ? title : en).split(' · ');
        const status = state === 'shipped' ? (fa ? 'منتشرشده در ۰٫۶٫۰' : 'Shipped in 0.6.0') : state === 'current' ? (fa ? 'پایه منتشرشده در ۰٫۶٫۱' : 'Foundation shipped in 0.6.1') : state === 'research' ? (fa ? 'در دست بررسی' : 'Exploring') : (fa ? 'در برنامه' : 'Planned');
        return <li key={en} data-state={state}><span className="path-node" aria-hidden="true">{index === 0 ? '✓' : String(index + 1).padStart(2, '0')}</span><article><div className="milestone-meta"><span>{status}</span><code>0{index + 1} / 06</code></div><h3>{name}</h3><p>{fa ? detail : body}</p>
          {index === 1 && <div className="milestone-scope"><strong>{fa ? 'در دسترس اکنون' : 'Available now'}</strong><p>{fa ? 'هدف دسترس‌پذیری و تأخیر بر پایهٔ نمونه‌های زمان‌بندی‌شده، بودجهٔ خطا، نرخ مصرف ۵ دقیقه و ۱ ساعت، خروجی محافظت‌شدهٔ Prometheus و شناسهٔ W3C trace برای اتصال به ابزارهای میزبان.' : 'Sample based availability and latency objectives, error budgets, 5-minute and 1-hour burn rates, protected Prometheus output and W3C trace correlation for host telemetry.'}</p><strong>{fa ? 'ادامهٔ این مرحله' : 'Still ahead'}</strong><p>{fa ? 'هشدار خودکار چندبازه‌ای برای مصرف بودجه، نگهداری مستقل متریک‌ها و اتصال کامل SDK تله‌متری. محاسبات فعلی به لاگ‌های نگهداری‌شده محدودند.' : 'Automatic multi-window budget alerts, independent metrics retention and full telemetry SDK integration. Current calculations cover retained check samples.'}</p><Link href="/docs/telemetry">{fa ? 'راهنمای هدف‌ها و تله‌متری' : 'Explore service objectives'} ↗</Link></div>}
          <details><summary>{fa ? 'معیار پذیرش مرحله' : 'Milestone acceptance'}</summary><p>{fa ? check : test}</p></details><a className="milestone-reference" href={url}>{ref} ↗</a></article></li>;
      })}</ol>
    </section>
    <section className="roadmap-shipped"><div><span className="roadmap-kicker">SHIPPED / 0.6.0</span><h2>{fa ? 'از نتیجهٔ پایش تا اعلان' : 'From check to notification'}</h2><p>{fa ? 'مدیریت رخداد و اعلان منتشر شده است. مسیر قطعی، سکوت تعمیرات و بازیابی را امتحان کنید.' : 'Incident handling and notification routing are live. Walk through failure, maintenance and recovery.'}</p></div><IncidentPreview fa={fa}/></section>
    <NetworkRoadmap fa={fa}/>
    <section><h2>{fa ? 'قدم بعدی را با هم بسازیم' : 'Help shape the next step'}</h2><p>{fa ? 'اولویت‌ها بر اساس تجربهٔ واقعی اپراتورها تکمیل می‌شوند. زمان مراحل آینده قطعی نیست؛ یک رخداد، سیگنال گمشده و روش آزمون راه‌حل را پیشنهاد دهید.' : 'Priorities evolve with real operator experience. Future stages have no fixed release date. Share an incident, the missing signal and a way to test a solution.'}</p><a href={repoUrl+'/issues'}>{fa ? 'مشارکت در گیت‌هاب' : 'Discuss on GitHub'} ↗</a></section>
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
