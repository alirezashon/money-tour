import { guides, translatedGuides } from './guides';
import { languagesFor, productRoutes, siteUrl } from './seo';

export const dynamic = 'force-static';

export default function sitemap() {
  const routes = ['', 'monitoring-terms/', 'fa/', 'demo/', 'fa/demo/', ...productRoutes.flatMap(slug => [slug + '/', 'fa/' + slug + '/']), ...[...guides, ...translatedGuides].map(([id]) => 'docs/' + id + '/')];
  return routes.map(route => {
    const languages = languagesFor(route);
    return { url: siteUrl(route), ...(languages && { alternates: { languages } }) };
  });
}
