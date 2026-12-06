import { sections } from '../../product/catalog';
import { ProductPage, metadataFor } from '../../product/product';

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(sections).map(section => ({ section }));
export async function generateMetadata({ params }) {
  return metadataFor((await params).section, 'fa');
}
export default async function Page({ params }) {
  return <ProductPage section={(await params).section} lang="fa"/>;
}
