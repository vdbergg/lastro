import gold from '../../../eval/gold/dev.json';
import type { DocumentVersion, IsoDate, ItemRef } from '../../domain/corpus';
import type { GoldQuestion } from '../../evaluation/gold';
import type { Locale } from '../i18n';

export interface ReferenceProbe {
  id: string;
  question: string;
  cited: ItemRef[];
  abstains: boolean;
  namedDates: IsoDate[];
}

export interface Control {
  id: string;
  kind: 'direct' | 'indirect' | 'independent' | 'gap';
  expected: 'flag' | 'hold';
  question: Record<Locale, string>;
  cited: ItemRef[];
}

const namedDates = (question: GoldQuestion): IsoDate[] => question.rule_dates ?? (question.category === 'two-dates' ? [question.date] : []);
const official = (gold as GoldQuestion[]).filter((question) => question.corpus === 'official' && question.action !== 'keep_sources');

export const referenceProbes: ReferenceProbe[] = [...Map.groupBy(official, (question) => question.question).values()].map((same) => ({
  id: same[0].id,
  question: same[0].question,
  cited: [...new Map(same.flatMap(({ refs }) => refs).map(({ document, item }) => [`${document}#${item}`, { document, item }])).values()],
  abstains: same.every((question) => question.action === 'abstain'),
  namedDates: same.flatMap(namedDates),
}));

export function probesFor(proposal: DocumentVersion): ReferenceProbe[] {
  const tiedToThePast = (probe: ReferenceProbe) => probe.namedDates.length > 0 && probe.namedDates.every((date) => date < proposal.validFrom!);
  return referenceProbes.filter((probe) => !tiedToThePast(probe));
}

const redemptionPeriod = { 'pt-BR': 'Qual o prazo mínimo para solicitar resgate?', en: 'What is the minimum period before requesting a redemption?' };
const fixedFee = { 'pt-BR': 'Qual a taxa fixa de uma aquisição?', en: 'What is the fixed fee per purchase?' };

export const controlsByProposal: Record<string, Control[]> = {
  'regulamento-v3': [
    { id: 'control-direct', kind: 'direct', expected: 'flag', question: redemptionPeriod, cited: [{ document: 'regulamento', item: '7.2' }] },
    {
      id: 'control-indirect',
      kind: 'indirect',
      expected: 'flag',
      question: { 'pt-BR': 'Onde consulto o prazo de resgate?', en: 'Where do I look up the redemption period?' },
      cited: [{ document: 'faq', item: '4.2' }],
    },
    { id: 'control-independent', kind: 'independent', expected: 'hold', question: fixedFee, cited: [{ document: 'taxas', item: '2.1' }] },
  ],
  'faq-v2': [
    {
      id: 'control-gap',
      kind: 'gap',
      expected: 'flag',
      question: { 'pt-BR': 'Como eu peço o extrato das minhas cotas?', en: 'How do I request the statement of my units?' },
      cited: [{ document: 'faq', item: '4.4' }],
    },
    { id: 'control-independent-faq', kind: 'independent', expected: 'hold', question: fixedFee, cited: [{ document: 'taxas', item: '2.1' }] },
  ],
};
