export default function PagePending({ fa = false }) {
  return <main className="home page-pending" lang={fa ? 'fa' : 'en'} dir={fa ? 'rtl' : 'ltr'}>
    <p role="status"><i aria-hidden="true"/>{fa ? 'در حال بارگذاری صفحه…' : 'Loading page…'}</p>
  </main>;
}
