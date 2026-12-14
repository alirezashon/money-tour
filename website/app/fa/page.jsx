import { workspaceUrl } from '../workspace-url';
import SignalMonitor from '../signal-monitor';
import Link from 'next/link';
import { ProductLinks } from '../product/product';
import SupportSection from '../support-section';
import CheckWalkthrough from '../check-walkthrough';
import RelatedLinks from '../related-links';
import {npmUrl, pageMetadata} from '../seo';

export const metadata = pageMetadata('fa/', 'مانی‌تور | پکیج npm برای مانیتورینگ Node.js', 'پکیج مانیتورینگ npm برای Node.js؛ با Money Tour سلامت سرویس، هشدار رخداد، هدف سطح سرویس و خروجی Prometheus را در پنل خودتان ببینید.', 'fa');
const guides = [['start-fa','شروع کار','راه‌اندازی اولین پایش'],['operations-fa','راهنمای مسئول شیفت','بررسی وضعیت و خطاها'],['probes','پروتکل‌ها','راهنمای فنی انگلیسی'],['integration','اتصال به پنل','احراز هویت و مدیریت مسیرها'],['storage','ذخیره‌سازی','مسیر داده و نگهداری'],['api','مرجع API','عملیات و رویدادها'],['contribute','مشارکت','توسعه و تست']];
export default function Home(){return <main className="home" lang="fa" dir="rtl">
<section className="hero"><div className="hero-copy"><span className="overline" dir="ltr">MONEY TOUR / NPM MONITOR</span><h1>اتاق کنترل<br/><em>سرویس‌های شما.</em></h1><p>وقتی سرویسی جواب نمی‌دهد، از همان پنل مدیریت ببین آخرین پاسخ سالم چه زمانی رسید و کدام بررسی خطا داد. مانی‌تور یک پکیج مانیتورینگ npm برای Node.js است؛ با یک وابستگی کوچک شروع کن و ایمیل، YAML و فونت را هنگام نیاز اضافه کن.</p><div className="actions"><Link className="button" href="/docs/start-fa">نصب و اولین پایش ←</Link><a href={workspaceUrl(true)}>آزمایش رایگان در مرورگر</a><a href={npmUrl}>پکیج مانی‌تور در npm ↗</a></div></div><SignalMonitor fa /></section>
<ProductLinks fa />
    <CheckWalkthrough persian />
<section id="docs"><h2>راهنمای مانی‌تور</h2><div className="guide-cards">{guides.map(([id,title,description])=><Link key={id} href={'/docs/'+id}><strong>{title}</strong><p>{description}</p><span>←</span></Link>)}</div></section>
<RelatedLinks persian />
    <SupportSection language="fa" /></main>}
