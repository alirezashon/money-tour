import { messages } from './messages';

export type Language = 'fa' | 'en' | 'ar';
export const languages = ['fa', 'en', 'ar'] as const;
export const localeNames = { fa: 'fa-IR', en: 'en-GB', ar: 'ar-u-nu-arab' } as const;
export function resolveLanguage(value: unknown): Language { return value === 'fa' || value === 'ar' ? value : 'en'; }
export function direction(language: Language) { return language === 'en' ? 'ltr' : 'rtl'; }
type Values = Record<string, string | number>;
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const templates = Object.keys(messages).filter(key => /\{\w+\}/.test(key)).map(key => {
  const names = [...key.matchAll(/\{(\w+)\}/g)].map(match => match[1]!);
  return { key, names, pattern: new RegExp('^' + key.split(/\{\w+\}/).map(escape).join('(.+?)') + '$', 's') };
});
export function translate(language: Language, key: string, values?: Values): string {
  const text = language === 'fa' ? key : messages[key]?.[language === 'en' ? 0 : 1] ?? key;
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) => values?.[name] === undefined ? placeholder : String(values[name]));
}
// Server responses and notices keep their original keys in state and storage.
// Localize only known system messages; never translate a monitor name or API payload.
export function translateMessage(language: Language, message: string): string {
  if (messages[message]) return translate(language, message);
  for (const template of templates) {
    const match = message.match(template.pattern);
    if (!match) continue;
    const values = Object.fromEntries(template.names.map((name, index) => [name, name === 'label' ? translate(language, match[index + 1]!) : match[index + 1]!]));
    return translate(language, template.key, values);
  }
  return message;
}
export function createFormatters(language: Language) {
  const locale = localeNames[language];
  const numbers = new Intl.NumberFormat(locale);
  const times = new Intl.DateTimeFormat(locale, { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
  return {
    number: (value: number) => numbers.format(value),
    time: (value: string | number) => times.format(new Date(value)),
    formatTime: (value: string | number | null | undefined) => value == null || Number.isNaN(new Date(value).getTime()) ? '—' : dates.format(new Date(value)),
  };
}
