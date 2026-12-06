import { guides, translatedGuides } from './guides';
import { languagesFor, siteUrl } from './seo';

export const dynamic = 'force-static';

export default function sitemap() {
  const routes = ['', 'fa/', 'demo/', 'fa/demo/', ...[...guides, ...translatedGuides].map(([id]) => 'docs/' + id + '/')];
  return routes.map(route => {
    const languages = languagesFor(route);
    return { url: siteUrl(route), ...(languages && { alternates: { languages } }) };
  });
}
