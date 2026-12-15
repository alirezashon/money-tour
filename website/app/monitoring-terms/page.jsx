import Link from 'next/link';
import vocabulary from '../monitoring-terms.json';
import './terms.css';
import { pageMetadata } from '../seo';

export const metadata = pageMetadata('monitoring-terms/', 'Monitoring terms in different languages | Money Tour', 'A multilingual reference for software monitoring terminology, with an English guide to uptime, service health and the open-source Money Tour npm package.');

export default function MonitoringTerms() {
  return <main className="home" lang="en">
    <h1>Software monitoring terms in different languages</h1>
    <p>Monitoring means checking a service over time to understand its availability and health. A monitor is a configured check. In Money Tour, checks can measure response time and record incidents for services in a Node.js application.</p>
    <p>People use different words for monitoring. The following reference maps general terms to the English concept. Some terms have other meanings, including physical surveillance or a display. Usage varies by region and technical context.</p>
    <div className="terms-table"><table><caption>Monitoring terminology by language</caption><thead><tr><th scope="col">Language</th><th scope="col">Terms</th><th scope="col">English concept</th></tr></thead>
      <tbody>{vocabulary.languages.map(item => <tr key={item.code}><th scope="row">{item.language}</th><td><span lang={item.code} dir="auto">{item.terms.map((term,index)=><span key={term}>{index > 0 && ', '}<bdi>{term}</bdi></span>)}</span></td><td>{item.english}</td></tr>)}</tbody></table></div>
    <p>These translations are an editorial starting point, not search-volume measurements. Help improve technical terminology and regional variants through the project repository. Sources include <a href="https://www.verbformen.de/deklination/substantive/Monitoring.htm">Netzverb</a> and <a href="https://en.wiktionary.org/wiki/monitoring">Wiktionary</a>. Regional technical usage needs further review.</p>
    <p><Link href="/docs/start">Install Money Tour and create a monitor</Link> · <a href="https://www.npmjs.com/package/money-tour">View the open-source npm package</a> · <a href="https://github.com/alirezashon/money-tour/issues">Suggest a correction</a></p>
  </main>;
}
