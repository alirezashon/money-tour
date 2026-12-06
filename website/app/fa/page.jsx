import Link from 'next/link';
import { ProductLinks } from '../product/product';
import SupportSection from '../support-section';
import CheckWalkthrough from '../check-walkthrough';
import RelatedLinks from '../related-links';
import {npmUrl, pageMetadata} from '../seo';

export const metadata = pageMetadata('fa/', 'مانی‌تور | داشبورد پایش سرویس‌های Node.js', 'پکیج مانی‌تور را از npm نصب کنید و سلامت سرویس‌ها، زمان پاسخ، نتایج زنده و لاگ‌ها را از پنل مدیریت خودتان بررسی کنید.', 'fa');
const guides = [['start-fa','شروع کار','راه‌اندازی اولین پایش'],['operations-fa','راهنمای مسئول شیفت','بررسی وضعیت و خطاها'],['probes','پروتکل‌ها','راهنمای فنی انگلیسی'],['integration','اتصال به پنل','احراز هویت و مدیریت مسیرها'],['storage','ذخیره‌سازی','مسیر داده و نگهداری'],['api','مرجع API','عملیات و رویدادها'],['contribute','مشارکت','توسعه و تست']];
const base=process.env.NEXT_PUBLIC_BASE_PATH || '';
export default function Home(){return <main className="home" lang="fa" dir="rtl">
<section className="hero"><div className="hero-copy"><span className="overline" dir="ltr">MONEY TOUR / NODE.JS</span><h1>اتاق کنترل<br/><em>سرویس‌های شما.</em></h1><p>مانی‌تور را در پنل خودتان نصب کنید. وضعیت سرویس‌ها، زمان پاسخ و بررسی‌های ناموفق را زنده ببینید و از همان‌جا دلیل خطا را دنبال کنید.</p><div className="actions"><Link className="button" href="/docs/start-fa">نصب و اولین پایش ←</Link><Link href="/fa/demo">آزمایش آنلاین مانی‌تور</Link><a href={npmUrl}>پکیج مانی‌تور در npm ↗</a></div></div><figure className="brand-print"><img src={base+'/money-tour.webp'} alt="نشان مانی‌تور؛ تور صیادی، بیت‌کوین، دلار و سرور" width="360" height="315"/><figcaption><b>MONEY TOUR</b><span>مانی‌تور</span></figcaption></figure></section>
<ProductLinks fa />
    <CheckWalkthrough persian />
<section id="docs"><h2>راهنمای مانی‌تور</h2><div className="guide-cards">{guides.map(([id,title,description])=><Link key={id} href={'/docs/'+id}><strong>{title}</strong><p>{description}</p><span>←</span></Link>)}</div></section>
<RelatedLinks persian />
    <SupportSection language="fa" /></main>}
