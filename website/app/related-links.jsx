import Link from 'next/link';
import { launchPost, npmUrl, repoUrl } from './seo';

export default function RelatedLinks({ persian = false }) {
  const links = [
    [launchPost, persian ? 'پست لینکدین' : 'LinkedIn post'],
    [repoUrl, persian ? 'مخزن گیت‌هاب' : 'GitHub repository'],
    [npmUrl, persian ? 'پکیج npm' : 'npm package'],
  ];

  return (
    <section className="related-links" id="related-links" aria-labelledby="story">
      <h2 id="story">{persian ? 'لینک‌های مرتبط' : 'Related links'}</h2>
      <p><Link href="/monitoring-terms">{persian ? 'واژه‌های پایش در زبان‌های گوناگون' : 'Monitoring terminology in different languages'}</Link></p>
      <ul>{links.map(([url, title]) => (
        <li key={url}><a href={url}>{title}<span aria-hidden="true">↗</span></a></li>
      ))}</ul>
    </section>
  );
}
