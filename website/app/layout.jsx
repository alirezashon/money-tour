import Link from 'next/link';
import '@fontsource-variable/vazirmatn';
import './site.css';
import {npmUrl, siteUrl} from './seo';

const base=process.env.NEXT_PUBLIC_BASE_PATH || '';
export const metadata = {
  metadataBase: new URL(siteUrl()),
  icons: {icon: [
    {url: base+'/favicon.ico', type: 'image/x-icon'},
    {url: base+'/favicon.png', type: 'image/png', sizes:'96x96'},
  ]},
};

export default function Layout({children}) {
  return <html lang="en" dir="ltr"><head><link rel="sitemap" type="application/xml" href={siteUrl('sitemap.xml')}/></head><body>
    <header className="sitebar"><Link href="/" className="wordmark"><img src={base+'/money-tour.webp'} alt="" width="38" height="38"/><b>Money Tour</b></Link>
      <nav aria-label="Main navigation"><Link href="/docs/start">Docs</Link><Link href="/#support">Support</Link><a href="https://github.com/alirezashon/money-tour">GitHub ↗</a></nav>
    </header>{children}
    <footer className="foot"><b>MONEY TOUR</b><a href={npmUrl}>Monitor services · Money Tour on npm</a><Link href="/docs/contribute">Contribute →</Link><Link href="/fa" lang="fa">فارسی</Link><span>MIT License</span></footer>
  </body></html>;
}
