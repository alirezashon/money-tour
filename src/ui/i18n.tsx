import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createFormatters, direction, resolveLanguage, translate, translateMessage, type Language } from './locale';
import { preferenceKey } from './paths';

function createLocale(language: Language) {
  return { language, dir: direction(language), ...createFormatters(language),
    t: (key: string, values?: Record<string, string | number>) => translate(language, key, values),
    message: (value: string) => translateMessage(language, value),
  };
}
const I18nContext = createContext({ ...createLocale('fa'), setLanguage: (_value: Language) => {} });
export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => resolveLanguage(document.documentElement.lang));
  const locale = useMemo(() => createLocale(language), [language]);
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = locale.dir;
    document.title = 'Money Tour · ' + locale.t('اتاق کنترل');
    try { localStorage.setItem(preferenceKey('language'), language); } catch { /* Optional browser storage. */ }
  }, [language, locale]);
  return <I18nContext.Provider value={{ ...locale, setLanguage }}>{children}</I18nContext.Provider>;
}
export const useI18n = () => useContext(I18nContext);
