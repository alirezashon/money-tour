import { workspaceUrl } from './workspace-url';
import SignalMonitor from './signal-monitor';
import Link from 'next/link';
import { ProductLinks } from './product/product';
import {guides} from './guides';
import {screens} from './screens';
import SupportSection from './support-section';
import CheckWalkthrough from './check-walkthrough';
import RelatedLinks from './related-links';
import {npmUrl, pageMetadata, software} from './seo';

export const metadata = pageMetadata('', 'npm monitor for Node.js | Money Tour', 'Monitor Node.js services with Money Tour, a lightweight npm monitor. Run live checks, incident alerts, service objectives and Prometheus metrics inside your app.');

const base=process.env.NEXT_PUBLIC_BASE_PATH || '';

export default function Home(){
  return <main className="home">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(software).replace(/</g, '\\u003c')}}/>
    <section className="hero"><div className="hero-copy"><span className="overline">MONEY TOUR / NPM MONITOR</span><h1>Monitor your services.<br/><em>From your own app.</em></h1><p>When a service goes quiet, see which check failed, how long it waited and what the last good response looked like. Install Money Tour from npm to monitor services inside your Node.js admin app. Start with one small runtime dependency; add email, YAML and a Persian font only when you use them.</p><div className="actions"><Link className="button" href="/docs/start">Run your first check →</Link><a href={workspaceUrl()}>Run a free browser check</a><a href={npmUrl}>Get Money Tour on npm ↗</a></div></div><SignalMonitor /></section>
    <ProductLinks />
    <CheckWalkthrough />
    <section id="screenshots"><h2>Explore the dashboard</h2><p>Actual dashboard views with sample services. Select an image to open it at full size.</p><div className="shot-grid">{screens.map(([id,title,caption])=><figure key={id}><a href={base+'/screens/'+id+'.webp'}><img loading="lazy" className="product-shot" src={base+'/screens/'+id+'.webp'} width="1440" height="980" alt={title+' dashboard screenshot'}/></a><figcaption><strong>{title}</strong><p>{caption}</p></figcaption></figure>)}</div></section>
    <section id="docs"><h2>Field guide</h2><div className="guide-cards">{guides.map(([id,title,description])=><Link key={id} href={'/docs/'+id}><strong>{title}</strong><p>{description}</p><span>→</span></Link>)}</div></section>
    <RelatedLinks />
    <SupportSection />
  </main>;
}
