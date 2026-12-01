import { refKey, type DocumentVersion } from '../domain/corpus';
import { isIsoDate } from '../domain/dates';
import type { Question, VersionedRef } from '../domain/model';
import { at, stablePeriod, withDependencies, type Period } from '../domain/validity';
import type { ChatMessage, Provider } from '../llm/provider';
import { readCard, type CardFields } from './card';
import { buildPrompt, type Language } from './prompt';
import { sentencesInForce } from './sentences';

export interface Card extends CardFields {
  question: Question;
  dependsOn: VersionedRef[];
  validity: Period;
}

export type Outcome = { kind: 'card'; card: Card; attempts: number } | { kind: 'failed'; reason: string; attempts: number };

const ATTEMPTS = 2;

const retryable = (status: number) => status === 0 || status >= 500;

export async function answerQuestion(provider: Provider, corpus: DocumentVersion[], question: Question, language: Language): Promise<Outcome> {
  if (!isIsoDate(question.date)) return { kind: 'failed', reason: 'invalid date', attempts: 0 };
  const sentences = sentencesInForce(corpus, question.date);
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
    return { kind: 'card', attempts: attempt, card: { ...read.card, question, dependsOn, validity: stablePeriod(corpus, refs, question.date) } };
  }
  return { kind: 'failed', reason, attempts: ATTEMPTS };
}
