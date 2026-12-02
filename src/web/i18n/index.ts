import ptBR from './pt-BR.json';
import en from './en.json';

export const locales = ['pt-BR', 'en'] as const;
export type Locale = (typeof locales)[number];
export type MessageKey = keyof typeof ptBR;
export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

const messages: Record<Locale, Record<MessageKey, string>> = { 'pt-BR': ptBR, en };

export function resolveLocale(requested: string | null | undefined): Locale {
  return locales.find((locale) => locale === requested) ?? 'pt-BR';
}

export function otherLocale(locale: Locale): Locale {
  return locale === 'pt-BR' ? 'en' : 'pt-BR';
}

export function translator(locale: Locale): Translate {
  return (key, params = {}) => messages[locale][key].replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));
}

export function documentKey(document: string): MessageKey {
  return `document.${document}` as MessageKey;
}

export const formatMoment = (locale: Locale, instant: Date): string =>
  new Intl.DateTimeFormat(locale, { day: '2-digit', month: locale === 'pt-BR' ? '2-digit' : 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(instant);

export function formatDate(locale: Locale, isoDate: string): string {
  const style = locale === 'pt-BR' ? 'short' : 'medium';
  return new Intl.DateTimeFormat(locale, { dateStyle: style, timeZone: 'UTC' }).format(new Date(`${isoDate}T00:00:00Z`));
}
