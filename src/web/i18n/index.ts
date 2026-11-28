import ptBR from './pt-BR.json';
import en from './en.json';

export const locales = ['pt-BR', 'en'] as const;
export type Locale = (typeof locales)[number];
export type MessageKey = keyof typeof ptBR;

const messages: Record<Locale, Record<MessageKey, string>> = { 'pt-BR': ptBR, en };

export function resolveLocale(requested: string | null | undefined): Locale {
  return locales.find((locale) => locale === requested) ?? 'pt-BR';
}

export function otherLocale(locale: Locale): Locale {
  return locale === 'pt-BR' ? 'en' : 'pt-BR';
}

export function translator(locale: Locale) {
  return (key: MessageKey) => messages[locale][key];
}
