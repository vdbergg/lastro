import type { IsoDate, ItemRef } from '../../domain/corpus';
import type { GapReason } from '../../domain/model';
import type { Locale } from '../i18n';

type Text = Record<Locale, string>;

export interface DeskRequest {
  id: string;
  question: Text;
  asked: IsoDate;
  reason: GapReason;
  closest: ItemRef[];
  stopped: Text;
  missing: Text;
  resolvedBy: ItemRef | null;
}

export const deskRequests: DeskRequest[] = [
  {
    id: 'L-012',
    question: { 'pt-BR': 'Qual a idade mínima para participar?', en: 'What is the minimum age to take part?' },
    asked: '2026-10-28',
    reason: 'no-evidence',
    closest: [{ document: 'regulamento', item: '1.1' }],
    stopped: {
      'pt-BR': 'Nenhum item fala de idade. O item 1.1 do regulamento manda encaminhar regra ausente para revisão humana.',
      en: 'No item mentions age. Item 1.1 of the rules says a missing rule goes to human review.',
    },
    missing: { 'pt-BR': 'Uma regra sobre idade mínima para investir.', en: 'A rule on the minimum age to invest.' },
    resolvedBy: null,
  },
  {
    id: 'L-013',
    question: { 'pt-BR': 'Depois de pedir resgate, recebo o dinheiro em quantas horas?', en: 'After I request a redemption, how many hours until I get the money?' },
    asked: '2026-10-28',
    reason: 'no-evidence',
    closest: [{ document: 'regulamento', item: '7.2' }],
    stopped: {
      'pt-BR': 'O item 7.2 diz a partir de quando o pedido pode ser feito e que o prazo de liquidação não está definido nesta base.',
      en: 'Item 7.2 says from when the request can be made and that the settlement period is not defined in this base.',
    },
    missing: { 'pt-BR': 'Um prazo para o dinheiro chegar depois do pedido.', en: 'A period for the money to arrive after the request.' },
    resolvedBy: null,
  },
  {
    id: 'L-014',
    question: { 'pt-BR': 'Como declaro isso no imposto de renda?', en: 'How do I report this on my income tax return?' },
    asked: '2026-10-28',
    reason: 'no-evidence',
    closest: [{ document: 'faq', item: '4.3' }],
    stopped: {
      'pt-BR': 'A pergunta frequente 4.3 diz que esta base não contém regras de imposto de renda.',
      en: 'FAQ 4.3 says this base has no income tax rules.',
    },
    missing: { 'pt-BR': 'Regras de declaração de imposto, que não fazem parte destes documentos.', en: 'Tax reporting rules, which are not part of these documents.' },
    resolvedBy: null,
  },
  {
    id: 'L-015',
    question: { 'pt-BR': 'Posso transferir minhas cotas para outro cotista?', en: 'Can I transfer my units to another unit holder?' },
    asked: '2026-09-10',
    reason: 'no-evidence',
    closest: [],
    stopped: {
      'pt-BR': 'O regulamento que valia nesta data não fala de transferência de cotas entre cotistas.',
      en: 'The rules valid on that date say nothing about transfers of units between unit holders.',
    },
    missing: { 'pt-BR': 'Uma regra sobre transferência de cotas.', en: 'A rule on transferring units.' },
    resolvedBy: { document: 'regulamento', item: '10.1' },
  },
  {
    id: 'L-016',
    question: { 'pt-BR': 'Como eu peço o extrato das minhas cotas?', en: 'How do I request the statement of my units?' },
    asked: '2026-11-20',
    reason: 'no-evidence',
    closest: [{ document: 'faq', item: '4.3' }],
    stopped: { 'pt-BR': 'As perguntas frequentes não falam de extrato.', en: 'The FAQ says nothing about statements.' },
    missing: { 'pt-BR': 'Como pedir o extrato e em quanto tempo ele chega.', en: 'How to request the statement and how long it takes.' },
    resolvedBy: { document: 'faq', item: '4.4' },
  },
];
