import './signal-monitor.css';

export default function SignalMonitor({ fa = false }) {
  return <figure className="signal-monitor">
    <div className="scope-window" aria-hidden="true">
      <div className="scope-bubbles"><i/><i/><i/><i/><i/></div>
      <div className="scope-dial">
        <div className="scope-sweep"/>
        <span className="scope-core"/>
        <span className="scope-target target-http"><b>HTTP</b></span>
        <span className="scope-target target-dns"><b>DNS</b></span>
        <span className="scope-target target-tls"><b>TLS</b></span>
      </div>
    </div>
    <figcaption><span><strong>{fa ? 'رادار سرویس‌ها' : 'Service radar'}</strong>
      <small>{fa ? 'نمای نمونهٔ پایش پروتکل‌ها' : 'Illustrated protocol checks'}</small></span>
      <label className="scope-control"><input type="checkbox" aria-label={fa ? 'توقف حرکت رادار و حباب‌ها' : 'Pause radar and bubble motion'}/>
        <span className="scope-pause">{fa ? 'توقف' : 'Pause'}</span><span className="scope-resume">{fa ? 'ادامه' : 'Resume'}</span></label>
    </figcaption>
  </figure>;
}
