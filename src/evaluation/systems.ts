import type { Outcome } from '../answering/answer';
import { parseDocument } from '../domain/corpus';
import { translator } from '../web/i18n';
import type { KitDocument } from './b1';
import type { CorpusName } from './gold';
import type { SystemOutput } from './grade';

const t = translator('pt-BR');

export function lastroOutput(outcome: Outcome): SystemOutput | null {
  if (outcome.kind === 'failed') return null;
  if (outcome.kind === 'gap') {
    const { gap } = outcome;
    const evidence = gap.reason === 'no-evidence' || gap.reason === 'conflict-without-priority';
    return {
      decision: 'not-covered',
      routed: true,
      citations: evidence && gap.closest ? [{ ...gap.closest.source }] : [],
      text: [t('gap.title'), t(`live.reason.${gap.reason}`), t('live.next')].join(' '),
    };
  }
  const { card } = outcome;
  return {
    decision: card.decision,
    routed: card.missing !== null,
    citations: [...new Map(card.citations.map(({ source }) => [`${source.document}/${source.version}/${source.item}`, { ...source }])).values()],
    text: [
      card.summary,
      card.missing ? `${t('live.missing')}: ${card.missing}` : '',
      card.notCovered.length ? `${t('card.not_said')}: ${card.notCovered.map(({ text }) => text).join(' ')}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

export interface SourceFile {
  name: string;
  content: string;
}

const versionKey = (file: SourceFile) => {
  const version = parseDocument(file.name, file.content);
  return `${version.document}@${version.version}`;
};

export function documentsFor(corpus: CorpusName, files: Record<'documents' | 'conflict' | 'adversarial', SourceFile[]>): KitDocument[] {
  const official = files.documents;
  if (corpus === 'official') return official;
  if (corpus === 'without-taxas') return official.filter((file) => parseDocument(file.name, file.content).document !== 'taxas');
  const copies = files[corpus];
  const replaced = new Set(copies.map(versionKey));
  return [...official.filter((file) => !replaced.has(versionKey(file))), ...copies];
}
