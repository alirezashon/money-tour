import Link from 'next/link';
import {notFound} from 'next/navigation';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import Markdown from 'react-markdown';
import gfm from 'remark-gfm';
import {guides,translatedGuides} from '../../guides';
import {pageMetadata} from '../../seo';

const entries=[...guides,...translatedGuides];
const repo='https://github.com/alirezashon/money-tour/blob/main/';
const publicDir='website/public/';
export const dynamicParams=false;
export function generateStaticParams(){return entries.map(([slug])=>({slug}))}

export async function generateMetadata({params}) {
  const {slug} = await params;
  const entry = entries.find(([id]) => id === slug);
  if (!entry) notFound();
  const language = slug.endsWith('-fa') ? 'fa' : 'en';
  const brand = language === 'fa' ? 'مانی‌تور' : 'Money Tour';
  return pageMetadata('docs/'+slug+'/', entry[1]+' | '+brand, entry[2], language);
}

export default async function Guide({params}){
  const {slug}=await params;
  const entry=entries.find(([id])=>id===slug);
  if(!entry) notFound();
  const fa=slug.endsWith('-fa');
  const source=await readFile(path.resolve('..',entry[3]),'utf8');
  const resolveFile=(href)=>path.posix.normalize(path.posix.join(path.posix.dirname(entry[3]),href));
  return <main className="guide">
    <nav aria-label="Documentation"><strong>Field guide</strong>{guides.map(([id,title])=><Link key={id} href={'/docs/'+id} aria-current={id===slug?'page':undefined}>{title}</Link>)}</nav>
    <article dir={fa?'rtl':'ltr'} lang={fa?'fa':'en'}><Markdown remarkPlugins={[gfm]} components={{
      a:({href,children})=>{
        if(!href || /^(?:https?:|#|mailto:)/.test(href))return <a href={href}>{children}</a>;
        const file=resolveFile(href);
        const internal=entries.find(g=>g[3]===file);
        return internal?<Link href={'/docs/'+internal[0]}>{children}</Link>:<a href={repo+file}>{children}</a>;
      },
      img:({src,alt})=>{
        const file=typeof src==='string'?resolveFile(src):'';
        const url=file.startsWith(publicDir)?(process.env.NEXT_PUBLIC_BASE_PATH||'')+'/'+file.slice(publicDir.length):src;
        return <a href={url}><img className="product-shot" loading="lazy" src={url} alt={alt??''}/></a>;
      }
    }}>{source}</Markdown><aside>{fa?'برای همکاری در پروژه، ':'Help improve the checks, translations or field guide. '}<Link href="/docs/contribute">{fa?'راهنمای همکاری':'Read the contribution guide →'}</Link></aside></article>
  </main>;
}
