import Link from 'next/link';
import '@fontsource-variable/vazirmatn';
import './site.css';
export const metadata = {title:'مانی‌تور | Money Tour',description:'راهنمای نصب و استفاده از مانی‌تور، داشبورد متن‌باز پایش سرویس‌ها برای Node.js.'};
const root=process.env.NEXT_PUBLIC_BASE_PATH || '';
export default function Layout({children}) {
  return <html lang="fa" dir="rtl"><body><header className="sitebar"><Link href="/" className="wordmark"><img src={root+'/money-tour.webp'} alt="" width="38" height="38"/><b>مانی‌تور</b></Link><nav><Link href="/docs/start">مستندات</Link><Link href="/#support">حمایت</Link><a href="https://github.com/alirezashon/money-tour" lang="en">GitHub ↗</a></nav></header>{children}<footer className="foot"><b dir="ltr">MONEY TOUR</b><Link href="/docs/contribute">مشارکت در توسعه ←</Link><span dir="ltr">MIT License</span></footer></body></html>;
}
