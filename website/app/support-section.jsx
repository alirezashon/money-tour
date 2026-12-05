import project from '../../package.json';

export default function SupportSection({ language = 'en' }) {
  const persian = language === 'fa';
  const fundingUrl = typeof project.funding === 'string' ? project.funding : project.funding?.url;

  return (
    <section id="support" className="support">
      <div>
        <h2>{persian ? 'یک قهوه برای مانی‌تور' : 'Buy Money Tour a coffee'}</h2>
        <p>{fundingUrl
          ? (persian ? 'با حمایتت به توسعه و نگهداری مانی‌تور کمک می‌کنی.' : 'Help fund development and maintenance of Money Tour.')
          : (persian ? 'لینک حمایت مالی بعد از راه‌اندازی حساب در همین بخش قرار می‌گیرد.' : 'Donations will open once the project has a funding account.')}</p>
      </div>
      {fundingUrl
        ? <a className="button" href={fundingUrl}>{persian ? 'حمایت از مانی‌تور' : 'Support Money Tour'}</a>
        : <span>{persian ? 'به‌زودی' : 'Coming soon'}</span>}
    </section>
  );
}
