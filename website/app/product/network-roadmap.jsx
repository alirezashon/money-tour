import './network-roadmap.css';

const equipment = [
  {
    id: 'routing', standard: 'IF-MIB', url: 'https://www.rfc-editor.org/rfc/rfc2863.html',
    en: ['Edge router', 'Cisco routers and ISP uplinks', 'Track uplink utilization, BGP peer state where available, and latency, loss and jitter from each end of a provider link.', 'Fail over to the backup carrier. The operator can identify the affected peer and see whether traffic recovered on the alternate link.'],
    fa: ['روتر مرزی', 'روترهای سیسکو و لینک‌های بالادست', 'مصرف پهنای باند، وضعیت همسایهٔ BGP در تجهیزات سازگار و تأخیر، اتلاف بسته و نوسان تأخیر را از دو سر لینک سرویس‌دهنده بسنجیم.', 'با انتقال ترافیک به اپراتور پشتیبان، مسئول شیفت همسایهٔ قطع‌شده و بازگشت ترافیک روی مسیر دوم را ببیند.'],
  },
  {
    id: 'switching', standard: 'Cisco interface counters', url: 'https://www.cisco.com/c/en/us/support/docs/ip/simple-network-management-protocol-snmp/26007-faq-snmpcounter.html',
    en: ['Switch', 'Switch ports and optics', 'Start with read-only SNMPv3 on operator-registered devices. Collect interface speed, 64-bit traffic counters, errors and discards. Add optical receive power on models that expose it.', 'Replay a port flap and a counter reset. Show the affected interface without drawing a false traffic spike.'],
    fa: ['سوئیچ', 'پورت‌های سوئیچ و ماژول‌های نوری', 'از SNMPv3 فقط‌خواندنی روی تجهیزات ثبت‌شده شروع کنیم. سرعت پورت، شمارندهٔ ۶۴ بیتی ترافیک، خطا و بسته‌های کنارگذاشته‌شده را بخوانیم. توان نوری دریافتی برای مدل‌های سازگار اضافه شود.', 'در تست قطع و وصل پورت و بازنشانی شمارنده، پورت درست مشخص شود و نمودار جهش کاذب ترافیک نشان ندهد.'],
  },
  {
    id: 'radio', standard: 'Microwave radio link model', url: 'https://www.rfc-editor.org/rfc/rfc8561.html',
    en: ['Radio link', 'Point-to-point radio backhaul', 'Pair both radios on a link. Compare receive signal level, signal-to-noise ratio, modulation and available capacity where the radio exports them.', 'Replay a fading signal with both radios still reachable. Identify the degrading direction before the link drops.'],
    fa: ['لینک رادیویی', 'رادیوهای نقطه‌به‌نقطه', 'دو رادیوی هر لینک را جفت کنیم و سطح سیگنال دریافتی، نسبت سیگنال به نویز، مدولاسیون و ظرفیت را در مدل‌هایی که ارائه می‌کنند کنار هم ببینیم.', 'در بازپخش افت سیگنال، هر دو رادیو هنوز در دسترس باشند و جهت افت کیفیت پیش از قطع کامل مشخص شود.'],
  },
  {
    id: 'tower', standard: 'UPS-MIB', url: 'https://www.rfc-editor.org/rfc/rfc1628.html',
    en: ['Tower site', 'Tower power and site dependencies', 'Group radios, switches and links by site. With a UPS or environmental sensor, track mains loss, remaining runtime and cabinet temperature.', 'Simulate a mains outage followed by battery exhaustion. Preserve the sequence in one site incident and group the dependent device alerts.'],
    fa: ['سایت دکل', 'برق دکل و وابستگی تجهیزات سایت', 'رادیو، سوئیچ و لینک‌ها را بر اساس سایت گروه‌بندی کنیم. با دادهٔ یوپی‌اس یا حسگر محیطی، قطع برق شهر، زمان باقی‌ماندهٔ باتری و دمای رک را ثبت کنیم.', 'در شبیه‌سازی قطع برق و سپس اتمام باتری، ترتیب رویدادها در یک رخداد سایت بماند و هشدار تجهیزات وابسته زیر همان رخداد جمع شود.'],
  },
];

export default function NetworkRoadmap({ fa }) {
  const lang = fa ? 'fa' : 'en';
  return <section className="network-track" aria-labelledby="network-title">
    <h2 id="network-title">{fa ? 'پایش شبکهٔ اپراتور' : 'Carrier network monitoring'}</h2>
    <p>{fa ? 'امروز می‌توانید دسترسی تجهیزات را با پینگ یا اتصال TCP بررسی کنید. در مسیر پیشنهادی زیر، هر تجهیز را انتخاب کنید تا داده‌های مورد نیاز و آزمون پذیرش آن را ببینید.' : 'Today you can check device reachability with ping or TCP. Select a device on this proposed network path to see the signals we plan to collect and how we would test them.'}</p>
    <nav className="network-path" aria-label={fa ? 'تجهیزات پیشنهادی برای پایش' : 'Planned equipment profiles'}>
      {equipment.map(({id,[lang]:[name]}) => <a href={'#'+id} key={id}><span className={'net-glyph glyph-'+id} aria-hidden="true"><i/><b/></span><span>{name}</span></a>)}
    </nav>
    <div className="network-cards">{equipment.map(({id,standard,url,[lang]:[,name,signals,test]}) =>
      <article id={id} tabIndex={-1} key={id}><h3>{name}</h3><p>{signals}</p>
        <details><summary>{fa ? 'سناریوی آزمایش' : 'Test scenario'}</summary><p>{test}</p></details>
        <a href={url} lang="en" dir="ltr">{standard}</a></article>
    )}</div>
  </section>;
}
