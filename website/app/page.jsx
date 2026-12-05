import Link from 'next/link';
import {guides} from './guides';
import {screens} from './screens';
import {npmUrl, pageMetadata, software} from './seo';

export const metadata = pageMetadata('', 'Money Tour | Node.js service monitoring dashboard', 'Install the Money Tour npm package in your Node.js admin app. Monitor service health, stream live checks and investigate failures with audit logs.');

const base=process.env.NEXT_PUBLIC_BASE_PATH || '';

export default function Home(){
  return <main className="home">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(software).replace(/</g, '\\u003c')}}/>
    <section className="hero"><div className="hero-copy"><span className="overline">MONEY TOUR / NODE.JS</span><h1>Your service<br/><em>control room.</em></h1><p>Monitor your services inside your Node.js admin app with Money Tour. Follow live checks, investigate failures and see how long each service takes to respond.</p><div className="actions"><Link className="button" href="/docs/start">Run your first check →</Link><a href={npmUrl}>Get Money Tour on npm ↗</a></div></div><figure className="brand-print"><img src={base+'/money-tour.webp'} alt="A fishing net holding coins above a pair of servers" width="360" height="315"/><figcaption><b>MONEY TOUR</b></figcaption></figure></section>
    <section className="field"><div><span className="overline">OPERATOR GUIDE</span><h2>Investigate a failed check.</h2><p>Start with the incident queue. Open the service, inspect its latest result and follow the event in the audit log.</p><Link href="/docs/operations">Read the operator guide →</Link></div><a className="console-preview" href={base+'/screens/overview.webp'}><img className="product-shot" src={base+'/screens/overview.webp'} alt="Shift overview with one failing service in the incident queue" width="1440" height="980"/></a></section>
    <section id="screenshots"><h2>Explore the dashboard</h2><p>Actual dashboard views with sample services. Select an image to open it at full size.</p><div className="shot-grid">{screens.map(([id,title,caption])=><figure key={id}><a href={base+'/screens/'+id+'.webp'}><img loading="lazy" className="product-shot" src={base+'/screens/'+id+'.webp'} width="1440" height="980" alt={title+' dashboard screenshot'}/></a><figcaption><strong>{title}</strong><p>{caption}</p></figcaption></figure>)}</div></section>
    <section id="docs"><h2>Field guide</h2><div className="guide-cards">{guides.map(([id,title,description])=><Link key={id} href={'/docs/'+id}><strong>{title}</strong><p>{description}</p><span>→</span></Link>)}</div></section>
    <section id="support" className="support"><div><h2>Buy Money Tour a coffee</h2><p>Donations will open once the project has a funding account.</p></div><span>Coming soon</span></section>
  </main>;
}
