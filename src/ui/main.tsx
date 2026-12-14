import { useI18n, I18nProvider } from "./i18n";
import { StrictMode, useEffect, useState } from 'react';
import { ArrowUpLeft, Globe2, Moon, Sun } from 'lucide-react';
import type { CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MonitorWorkspace } from './monitor-workspace';
import { PublicMonitor } from './public-monitor';
import { appPath, currentPath, preferenceKey } from './paths';
import type { Language } from './locale';
import { RuntimeContext, type RuntimeConfig } from './runtime';
import { TelemetryPanel } from './telemetry-panel';
import { LogsPanel } from './logs-panel';

const queryClient = new QueryClient();
function LanguageControls() {
  const { language, setLanguage, t } = useI18n();
  return <label className="language-switch"><span className="sr-only">{t('انتخاب زبان')}</span><Globe2 size={14} aria-hidden="true" /><select aria-label={t('انتخاب زبان')} value={language} onChange={event => setLanguage(event.target.value as Language)}><option value="fa" lang="fa">فارسی</option><option value="en" lang="en">English</option><option value="ar" lang="ar">العربية</option></select></label>;
}
function ThemeControls() {
  const { t } = useI18n();
  const [theme, setTheme] = useState(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try { localStorage.setItem(preferenceKey('theme'), theme); } catch { /* Storage may be unavailable. */ }
  }, [theme]);
  return <div className="theme-switch" role="group" aria-label={t("انتخاب تم صفحه")}><button aria-label={t("تم روشن")} title={t("تم روشن")} aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun size={14} /><span>{t("روشن")}</span></button><button aria-label={t("تم تیره")} title={t("تم تیره")} aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={14} /><span>{t("تیره")}</span></button></div>;
}
function App() {
  const { t, message } = useI18n();
  const [config, setConfig] = useState<RuntimeConfig | null>(null);
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const load = () => fetch(appPath('/api/config')).then(res => res.json()).then(result => setConfig(result.data)).catch(() => setError('اتصال به سرور برقرار نشد.'));
  useEffect(() => { void load(); }, []);
  const content = !config ? <p role="status" className="loading-screen">{error ? message(error) : t("در حال دریافت تنظیمات…")}</p> : !config.authenticated && currentPath() !== '/status' ? <form className="mx-auto mt-24 grid max-w-sm gap-4 rounded-2xl border border-slate-200 bg-white p-6" onSubmit={async event => {
    event.preventDefault(); setError('');
    const response = await fetch(appPath('/api/session'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
    setToken('');
    if (response.ok) await load(); else setError('کلید دسترسی معتبر نیست.');
  }}><h1 className="text-xl font-bold">{t("ورود به مانیتور")}</h1><label>{t("کلید دسترسی")}<input type="password" autoComplete="current-password" value={token} onChange={event => setToken(event.target.value)} className="mt-2 w-full rounded-lg border p-2" /></label><button className="rounded-lg bg-violet-700 p-2 text-white">{t("ورود")}</button>{error && <p role="alert">{message(error)}</p>}</form> : currentPath() === '/status' ? <PublicMonitor signedIn={config.authenticated} /> : currentPath() === '/telemetry' ? <TelemetryPanel /> : currentPath() === '/logs' ? <LogsPanel /> : <MonitorWorkspace defaultDocsUrl={config.defaultSpecUrl} />;
  return <RuntimeContext.Provider value={config}><div className="monitor-app">
    <div className="ambient-background" aria-hidden="true"><div className="ambient-grid" />{Array.from({ length: 7 }, (_, index) => <i className="ambient-bubble" key={index} style={{ '--i': index } as CSSProperties} />)}</div>
    <div className="app-container"><header className="app-topbar"><a className="brand" href={appPath()} aria-label={config?.branding?.name || "Money Tour"}><img className="money-emblem" src={appPath("/money-tour.webp")} alt="" width="46" height="46"/><span><strong dir="ltr">{config?.branding?.name || <>MONEY<span>TOUR</span></>}</strong><small>{config?.branding?.tagline || t("دید کامل. کنترل دقیق.")}</small></span></a><nav className="main-navigation" aria-label={t("ناوبری اصلی")}><a href={appPath()} aria-current={currentPath() === '/' ? 'page' : undefined}>{t("اتاق کنترل")}</a><a href={appPath("/status")} aria-current={currentPath() === '/status' ? 'page' : undefined}>{t("وضعیت عمومی")}<ArrowUpLeft size={12} /></a>{config?.authenticated && <a href={appPath("/logs")} aria-current={currentPath() === "/logs" ? "page" : undefined}>{t("لاگ‌ها")}</a>}{config?.authenticated && <a href={appPath('/telemetry')} aria-current={currentPath() === '/telemetry' ? 'page' : undefined}>{t('هدف‌های سطح سرویس')}</a>}</nav><div className="app-preferences"><LanguageControls /><ThemeControls /></div></header>{content}<footer className="app-footer"><span><span className="signal-dot" /> {t("با هر سیگنال، یک قدم جلوتر.")}</span><span dir="ltr">MONEY TOUR <span className="footer-separator">/</span> CONTROL ROOM</span></footer></div>
  </div></RuntimeContext.Provider>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={queryClient}><I18nProvider><App /></I18nProvider></QueryClientProvider></StrictMode>);
