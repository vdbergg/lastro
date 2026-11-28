import type { Decision } from '../../domain/model';
import type { Locale } from '../i18n';

export interface Quote {
  document: string;
  item: string;
  text: string;
}

export interface Answered {
  kind: 'answer';
  decision: Decision;
  summary: Record<Locale, string>;
  citations: Quote[];
  notCovered: Quote[];
}

export interface Unanswered {
  kind: 'gap';
  request: string;
  closest: Quote | null;
  whyNot: Record<Locale, string> | null;
}

export interface SimulatedAnswer {
  id: string;
  question: Record<Locale, string>;
  document: string;
  versions: Record<number, Answered | Unanswered>;
}

const redemption = (days: number) => ({
  document: 'regulamento',
  item: '7.2',
  text: `O pedido de resgate pode ser apresentado a partir de ${days} dias corridos após a aquisição.`,
});
const settlementUndefined = { document: 'regulamento', item: '7.2', text: 'O prazo de liquidação não está definido nesta base.' };
const transfer = { document: 'regulamento', item: '10.1', text: 'Não é permitida a transferência de cotas entre cotistas.' };
const channel = { document: 'regulamento', item: '7.4', text: 'O pedido de resgate é feito pelo assessor responsável pela conta.' };
const transferAnswer: Answered = {
  kind: 'answer',
  decision: 'no',
  summary: {
    'pt-BR': 'Os documentos não permitem transferir cotas entre cotistas.',
    en: 'The documents do not allow transferring units between unit holders.',
  },
  citations: [transfer],
  notCovered: [],
};
const incomeTax: Unanswered = {
  kind: 'gap',
  request: 'L-014',
  closest: { document: 'faq', item: '4.3', text: 'Esta base não contém regras de declaração de imposto de renda.' },
  whyNot: { 'pt-BR': 'diz que a regra não está aqui, mas não diz como declarar.', en: 'it says the rule is not here, but not how to report.' },
};

export const simulatedAnswers: SimulatedAnswer[] = [
  {
    id: 'a7k2',
    question: { 'pt-BR': 'Posso pedir o resgate 20 dias depois de investir?', en: 'Can I request a redemption 20 days after investing?' },
    document: 'regulamento',
    versions: {
      1: {
        kind: 'answer',
        decision: 'no',
        summary: {
          'pt-BR': 'O pedido só pode ser feito a partir de 60 dias corridos depois da compra.',
          en: 'The request can only be made from 60 calendar days after the purchase.',
        },
        citations: [redemption(60)],
        notCovered: [{ document: 'regulamento', item: '7.2', text: 'Esse é o prazo para solicitar, não uma promessa de liquidação imediata.' }],
      },
      2: {
        kind: 'answer',
        decision: 'no',
        summary: {
          'pt-BR': 'O pedido só pode ser feito a partir de 30 dias corridos depois da compra.',
          en: 'The request can only be made from 30 calendar days after the purchase.',
        },
        citations: [redemption(30)],
        notCovered: [settlementUndefined],
      },
      3: {
        kind: 'answer',
        decision: 'yes',
        summary: {
          'pt-BR': 'Com 20 dias, o pedido já pode ser feito, pelo assessor da conta. O mínimo é de 15 dias corridos depois da compra.',
          en: 'At 20 days the request can already be made, through the account advisor. The minimum is 15 calendar days after the purchase.',
        },
        citations: [redemption(15), channel],
        notCovered: [settlementUndefined],
      },
    },
  },
  {
    id: 'q9m4',
    question: { 'pt-BR': 'Posso transferir minhas cotas para outro cotista?', en: 'Can I transfer my units to another unit holder?' },
    document: 'regulamento',
    versions: {
      1: { kind: 'gap', request: 'L-015', closest: null, whyNot: null },
      2: transferAnswer,
      3: transferAnswer,
    },
  },
  {
    id: 'p3x8',
    question: { 'pt-BR': 'Como declaro isso no imposto de renda?', en: 'How do I report this on my income tax return?' },
    document: 'faq',
    versions: { 1: incomeTax, 2: incomeTax },
  },
];
