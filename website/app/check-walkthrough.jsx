'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import './showcase.css';

const base = process.env.NEXT_PUBLIC_BASE_PATH || '';
const steps = [
  {
    screen: 'overview',
    en: ['Find the failing service', 'Start in the incident queue to see which service needs attention and when its last check failed.', 'Shift overview'],
    fa: ['سرویس خطادار را پیدا کنید', 'در صف رخدادها ببینید کدام سرویس به بررسی نیاز دارد و آخرین پایش ناموفق آن چه زمانی بوده است.', 'نمای شیفت'],
  },
  {
    screen: 'live',
    en: ['Watch the next check', 'Run the check again. Follow the result and response time as they arrive in the live feed.', 'Live monitoring feed'],
    fa: ['پایش بعدی را زنده ببینید', 'پایش را دوباره اجرا کنید. نتیجه و زمان پاسخ را همان لحظه در فهرست بررسی‌های زنده ببینید.', 'بررسی‌های زنده'],
  },
  {
    screen: 'logs',
    en: ['Trace the event in Logs', 'Filter the audit log by service and time to review the sequence of checks around the failure.', 'Audit logs'],
    fa: ['رخداد را در لاگ پیدا کنید', 'لاگ را بر اساس سرویس و زمان فیلتر کنید تا ترتیب بررسی‌های قبل و بعد از خطا را ببینید.', 'لاگ رخدادها'],
  },
];

export default function CheckWalkthrough({ persian = false }) {
  const container = useRef(null);
  const [active, setActive] = useState(null);

  useEffect(() => {
    if (!window.IntersectionObserver) return;
    const layout = window.matchMedia('(min-width: 54rem) and (min-height: 36rem) and (prefers-reduced-motion: no-preference)');
    const panels = [...container.current.querySelectorAll('.tour-copy')];
    let observer;

    function update() {
      const midpoint = window.innerHeight * 0.5;
      const next = panels.findIndex(panel => panel.getBoundingClientRect().bottom >= midpoint);
      setActive(next < 0 ? panels.length - 1 : next);
    }

    function configure() {
      observer?.disconnect();
      if (!layout.matches) {
        setActive(null);
        return;
      }
      update();
      observer = new IntersectionObserver(update, { rootMargin: '-49% 0px -49% 0px' });
      panels.forEach(panel => observer.observe(panel));
    }

    configure();
    layout.addEventListener('change', configure);
    return () => {
      observer?.disconnect();
      layout.removeEventListener('change', configure);
    };
  }, []);

  return (
    <section className="walkthrough" aria-labelledby="walkthrough-title">
      <header className="tour-heading">
        <h2 id="walkthrough-title">{persian ? 'از هشدار تا لاگ' : 'From alert to audit log'}</h2>
        <Link href={persian ? '/docs/operations-fa' : '/docs/operations'}>
          {persian ? 'راهنمای مسئول شیفت ←' : 'Read the operator guide →'}
        </Link>
      </header>
      <div className="tour-steps" ref={container} data-tracking={active !== null}>
        {steps.map((step, index) => {
          const [title, description, view] = step[persian ? 'fa' : 'en'];
          return (
            <div className="tour-step" key={step.screen} data-active={active === index} style={{ '--step': index + 1 }}>
              <div className="tour-copy">
                <span className="tour-label">{view}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
              <figure className="tour-frame">
                <figcaption><span>{view}</span>
                  <span className="step-meter" aria-hidden="true">{steps.map((s, i) =>
                    <i key={s.screen} data-filled={i <= index} />
                  )}</span>
                </figcaption>
                <img src={base + '/screens/' + step.screen + '.webp'} alt={persian ? 'نمای داشبورد: ' + view : view + ' dashboard screenshot'} width="1440" height="980" loading="lazy" />
              </figure>
            </div>
          );
        })}
      </div>
    </section>
  );
}
