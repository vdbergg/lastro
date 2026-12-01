import type { IsoDate, ItemRef } from '../../domain/corpus';
import type { Locale } from '../i18n';

export interface GivenAnswer {
  id: string;
  question: Record<Locale, string>;
  given: IsoDate;
  cited: ItemRef[];
  byVersion: Record<number, Record<Locale, string>>;
}

export const givenAnswers: GivenAnswer[] = [
  {
    id: 'kit-q02',
    question: { 'pt-BR': 'Qual o prazo mínimo para solicitar resgate?', en: 'What is the minimum period before requesting a redemption?' },
    given: '2026-09-15',
    cited: [{ document: 'regulamento', item: '7.2' }],
    byVersion: {
      1: { 'pt-BR': '60 dias corridos depois da compra.', en: '60 calendar days after the purchase.' },
      2: { 'pt-BR': '30 dias corridos depois da compra.', en: '30 calendar days after the purchase.' },
      3: { 'pt-BR': '15 dias corridos depois da compra.', en: '15 calendar days after the purchase.' },
    },
  },
  {
    id: 'fixed-fee',
    question: { 'pt-BR': 'Qual a taxa fixa de uma aquisição?', en: 'What is the fixed fee per purchase?' },
    given: '2026-09-15',
    cited: [{ document: 'taxas', item: '2.1' }],
    byVersion: {
      1: { 'pt-BR': 'US$ 10 por aquisição.', en: 'US$ 10 per purchase.' },
      2: { 'pt-BR': 'US$ 10 por aquisição.', en: 'US$ 10 per purchase.' },
    },
  },
];
