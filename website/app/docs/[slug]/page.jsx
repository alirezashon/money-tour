import Link from 'next/link';
import {notFound} from 'next/navigation';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import Markdown from 'react-markdown';
import gfm from 'remark-gfm';
import {guides} from '../../guides';
export const dynamicParams=false;
export function generateStaticParams(){return guides.map(([slug])=>({slug}))}
const repo='https://github.com/alirezashon/money-tour/blob/main/';
export default async function Guide({params}){
 const {slug}=await params;
 const entry=guides.find(([id])=>id===slug);
 if(!entry) notFound();
 const source=await readFile(path.resolve('..',entry[3]),'utf8');
 const persian=['start','operations'].includes(slug);
 return <main className="guide"><nav aria-label="فهرست راهنما"><strong>مستندات مانی‌تور</strong>{guides.map(([id,title])=><Link key={id} href={'/docs/'+id} aria-current={id===slug?'page':undefined}>{title}</Link>)}</nav><article dir={persian?'rtl':'ltr'} lang={persian?'fa':'en'}><Markdown remarkPlugins={[gfm]} components={{a:({href,children})=>{
 if(!href || /^(?:https?:|#|mailto:)/.test(href))return <a href={href}>{children}</a>;
 const relative=path.posix.normalize(path.posix.join(path.posix.dirname(entry[3]),href));
 const internal=guides.find(g=>g[3]===relative);
 return internal?<Link href={'/docs/'+internal[0]}>{children}</Link>:<a href={repo+relative}>{children}</a>;
 }}}>{source}</Markdown><aside dir="rtl">برای بهبود این راهنما یا افزودن یک قابلیت، <a href="https://github.com/alirezashon/money-tour/blob/main/CONTRIBUTING.md">راهنمای همکاری</a> را بخوانید.</aside></article></main>;
}
