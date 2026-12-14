import pkg from '../../package.json';
import { translatedGuides } from './guides';

const site = new URL(process.env.SITE_URL || pkg.homepage);
if (!site.pathname.endsWith('/')) site.pathname += '/';

export const npmUrl = 'https://www.npmjs.com/package/' + pkg.name;
export const repoUrl = 'https://github.com/alirezashon/money-tour';
export const launchPost = 'https://www.linkedin.com/feed/update/urn:li:activity:7535050088897884160/';
export const siteUrl = (relative = '') => new URL(relative, site).href;

export const productRoutes = ['features', 'plans', 'roadmap'];

const translations = [
  ...productRoutes.map(slug => [slug + '/', 'fa/' + slug + '/']),
  ['', 'fa/'],
  ['demo/', 'fa/demo/'],
  ...translatedGuides.map(([slug]) => ['docs/' + slug.replace(/-fa$/, '') + '/', 'docs/' + slug + '/']),
];

export function languagesFor(route) {
  const pair = translations.find(paths => paths.includes(route));
  if (!pair) return undefined;
  return { en: siteUrl(pair[0]), fa: siteUrl(pair[1]), 'x-default': siteUrl(pair[0]) };
}

export function pageMetadata(route, title, description, language = 'en') {
  const url = siteUrl(route);
  const image = { url: siteUrl('screens/overview.webp'), width: 1440, height: 980, alt: 'Money Tour service monitoring dashboard' };
  return {
    title, description, keywords: ['npm monitor', 'monitor npm', 'Node.js monitoring', 'service monitoring', 'Money Tour', 'مانی‌تور', 'مانیتورینگ npm'],
    alternates: { canonical: url, languages: languagesFor(route) },
    openGraph: {
      type: route.startsWith('docs/') ? 'article' : 'website',
      siteName: 'Money Tour', title, description, url,
      locale: language === 'fa' ? 'fa_IR' : 'en_US', images: [image],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
  };
}

export const software = {
  '@context': 'https://schema.org', '@type': 'SoftwareApplication',
  '@id': siteUrl() + '#software', name: 'Money Tour', alternateName: ['Money Tour npm monitor', 'مانی‌تور'],
  url: siteUrl(), description: pkg.description,
  softwareVersion: pkg.version, applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Cross-platform', runtimePlatform: 'Node.js ' + pkg.engines.node,
  installUrl: npmUrl, sameAs: [npmUrl, repoUrl],
  license: repoUrl + '/blob/main/LICENSE', image: siteUrl('money-tour.webp'),
  screenshot: siteUrl('screens/overview.webp'),
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
};
