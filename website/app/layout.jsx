import Link from 'next/link';
import '@fontsource-variable/vazirmatn';
import './site.css';

export const metadata = {title:'Money Tour | Service monitoring',description:'Install Money Tour, monitor your services, and investigate failures from your own Node.js admin dashboard.'};
const base=process.env.NEXT_PUBLIC_BASE_PATH || '';

export default function Layout({children}) {
  return <html lang="en" dir="ltr"><body>
    <header className="sitebar"><Link href="/" className="wordmark"><img src={base+'/money-tour.webp'} alt="" width="38" height="38"/><b>Money Tour</b></Link>
      <nav aria-label="Main navigation"><Link href="/docs/start">Docs</Link><Link href="/#support">Support</Link><a href="https://github.com/alirezashon/money-tour">GitHub ↗</a></nav>
    </header>{children}
    <footer className="foot"><b>MONEY TOUR</b><Link href="/docs/contribute">Contribute →</Link><Link href="/fa" lang="fa">فارسی</Link><span>MIT License</span></footer>
  </body></html>;
}
