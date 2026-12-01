import { refKey, type DocumentVersion } from '../domain/corpus';
import { isIsoDate } from '../domain/dates';
import type { GapReason, Question, Sentence, VersionedRef } from '../domain/model';
import { at, inForce, stablePeriod, withDependencies, type Period } from '../domain/validity';
import type { ChatMessage, Provider } from '../llm/provider';
import { readCard, type CardFields } from './card';
import { soundsLikeAdvice, unsupported } from './checks';
import { buildPrompt, type Language } from './prompt';
import { sentencesInForce } from './sentences';

export interface Card extends CardFields {
  question: Question;
  dependsOn: VersionedRef[];
  validity: Period;
}

export type StoppedAt = 'documents' | 'model' | 'number' | 'advice';

export interface GapCard {
  question: Question;
  reason: GapReason;
  stoppedAt: StoppedAt;
  closest: Sentence | null;
  notCovered: Sentence[];
  consulted: VersionedRef[];
  unsupported: string[];
}

export type Outcome =
  | { kind: 'card'; card: Card; attempts: number }
  | { kind: 'gap'; gap: GapCard; attempts: number }
  | { kind: 'failed'; reason: string; attempts: number };

const ATTEMPTS = 2;

export const limited = (outcome: Outcome): boolean => outcome.kind === 'failed' && outcome.reason === 'provider status 429';

const retryable = (status: number) => status === 0 || status >= 500;

const consultedOn = (corpus: DocumentVersion[], date: string): VersionedRef[] =>
  corpus.filter((version) => inForce(version, date)).flatMap((version) => version.items.map((item) => ({ document: version.document, item: item.number, version: version.version })));

export async function answerQuestion(provider: Provider, corpus: DocumentVersion[], question: Question, language: Language): Promise<Outcome> {
  if (!isIsoDate(question.date)) return { kind: 'failed', reason: 'invalid date', attempts: 0 };
  const sentences = sentencesInForce(corpus, question.date);
  if (sentences.length === 0) {
    return { kind: 'gap', attempts: 0, gap: { question, reason: 'no-evidence', stoppedAt: 'documents', closest: null, notCovered: [], consulted: [], unsupported: [] } };
  }
  let messages: ChatMessage[] = buildPrompt(question, sentences, language);
  let reason = '';
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const completion = await provider.complete(messages);
    if (!completion.ok) {
      reason = `provider status ${completion.status}`;
      if (retryable(completion.status)) continue;
      return { kind: 'failed', reason, attempts: attempt };
    }
    const read = readCard(completion.text, sentences);
    if (!read.ok) {
      reason = read.reason;
      messages = [
        ...messages,
        { role: 'assistant', content: completion.text },
        { role: 'user', content: `A resposta anterior foi recusada: ${reason}. Responda de novo só com o objeto JSON pedido.` },
      ];
      continue;
    }
    const lookup = at(corpus, question.date);
    const shown = [...read.card.citations, ...read.card.notCovered];
    const refs = [...new Map(shown.map(({ source }) => [refKey(source), { document: source.document, item: source.item }])).values()];
    const dependsOn = withDependencies(refs, lookup).flatMap((ref) => {
      const located = lookup(ref);
      return located ? [{ ...ref, version: located.version.version }] : [];
    });
    const card: Card = { ...read.card, question, dependsOn, validity: stablePeriod(corpus, refs, question.date) };
    const gap = (gapReason: GapReason, stoppedAt: StoppedAt, values: string[] = []): Outcome => ({
      kind: 'gap',
      attempts: attempt,
      gap: { question, reason: gapReason, stoppedAt, closest: card.citations[0] ?? null, notCovered: card.notCovered, consulted: consultedOn(corpus, question.date), unsupported: values },
    });
    if (card.decision === 'not-covered') return gap(card.gapReason ?? 'no-evidence', 'model');
    const written = `${card.summary} ${card.missing ?? ''}`;
    const values = unsupported(written, {
      literal: [question.date, card.validity.from ?? '', card.validity.until ?? '', ...shown.flatMap(({ text, source }) => [text, source.item])],
      operands: [question.text, ...card.citations.map(({ text }) => text)],
    });
    const advice = soundsLikeAdvice(written);
    if (!advice && values.length === 0) return { kind: 'card', attempts: attempt, card };
    if (attempt === ATTEMPTS) return advice ? gap('advice-request', 'advice') : gap('no-evidence', 'number', values);
    reason = advice ? 'advice wording' : `not in the cited sentences: ${values.join(', ')}`;
    messages = [
      ...messages,
      { role: 'assistant', content: completion.text },
      {
        role: 'user',
        content: advice
          ? 'A resposta anterior foi recusada: soa como recomendação. Explique a regra sem recomendar. Responda de novo só com o objeto JSON pedido.'
          : `A resposta anterior foi recusada: ${values.join(', ')} não está nas frases citadas nem sai de uma conta com os números da pergunta e das frases. Responda de novo só com o objeto JSON pedido.`,
      },
    ];
  }
  return { kind: 'failed', reason, attempts: ATTEMPTS };
}
