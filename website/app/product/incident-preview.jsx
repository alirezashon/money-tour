'use client';
import { useState } from 'react';

const examples = [
  ['Failure','خرابی','DNS resolver','پاسخ‌دهندهٔ DNS','Two consecutive failures open one incident. Repeated failures keep the same incident ID.','بعد از دو خطای پیاپی یک رخداد باز می‌شود. خطاهای بعدی به همان رخداد تعلق دارند.','Network · On-call inbox','شبکه · صندوق کشیک'],
  ['Maintenance','تعمیرات','Database backup','پشتیبان‌گیری پایگاه داده','Checks continue during maintenance. A service still down after the window pages the on-call team on its next failing check.','پایش در بازهٔ تعمیرات ادامه دارد. اگر سرویس در اولین بررسی بعد از پایان سکوت هنوز قطع باشد، تیم کشیک هشدار می‌گیرد.','Infrastructure · Delivery muted','زیرساخت · ارسال در سکوت'],
  ['Recovery','بازیابی','DNS resolver','پاسخ‌دهندهٔ DNS','The next successful check closes the incident. The recovery email references the original failure message.','اولین بررسی موفق رخداد را می‌بندد. ایمیل بازیابی به پیام خرابی همان رخداد ارجاع می‌دهد.','Network · Recovery email','شبکه · ایمیل بازیابی'],
];
export default function IncidentPreview({fa}) {
  const [index, choose] = useState(0);
  const example = examples[index];
  return <section className="incident-preview"><header><h2>{fa ? 'از نتیجهٔ پایش تا اعلان' : 'From check to notification'}</h2>
    <p>{fa ? 'نمونه‌های تحویل اعلان در نسخهٔ آمادهٔ انتشار ۰٫۶' : 'Explore delivery scenarios in the 0.6 release candidate.'}</p></header>
    <div className="notice-switch" role="group" aria-label={fa ? 'سناریوی نمونه' : 'Example scenario'}>
      {examples.map(([en, label], i) => <button type="button" key={en} aria-pressed={index === i} onClick={() => choose(i)}>{fa ? label : en}</button>)}
    </div>
    <article aria-live="polite" data-state={index}><strong>{example[fa ? 3 : 2]}</strong>
    <p>{example[fa ? 5 : 4]}</p><footer>{example[fa ? 7 : 6]}</footer></article>
  </section>;
}
