import type { DocumentVersion, IsoDate, ItemRef } from '../../domain/corpus';
import { at, inForce, stablePeriod, type Period } from '../../domain/validity';
import { simulatedAnswers, type Answered, type Quote, type SimulatedAnswer, type Unanswered } from './simulated';

export interface Resolved {
  simulated: SimulatedAnswer;
  version: DocumentVersion;
  entry: Answered | Unanswered;
  literal: boolean;
  period: Period;
  receipt: string;
}

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export function findSimulated(question: string): SimulatedAnswer | null {
  const wanted = normalize(question);
  return simulatedAnswers.find((candidate) => Object.values(candidate.question).some((text) => normalize(text) === wanted)) ?? null;
}

export function simulatedById(id: string | null): SimulatedAnswer {
  return simulatedAnswers.find((candidate) => candidate.id === id) ?? simulatedAnswers[0];
}

export function isLiteral(corpus: DocumentVersion[], date: IsoDate, quote: Quote): boolean {
  return at(corpus, date)(quote)?.item.text.includes(quote.text) ?? false;
}

function receiptFor(id: string, version: number): string {
  let hash = 2166136261;
  for (const char of `${id}:${version}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return `R-${(hash >>> 0).toString(36).toUpperCase().padStart(7, '0').slice(-5)}`;
}

export function resolve(corpus: DocumentVersion[], simulated: SimulatedAnswer, date: IsoDate): Resolved | null {
  const version = corpus.find((candidate) => candidate.document === simulated.document && inForce(candidate, date));
  const entry = version && simulated.versions[version.version];
  if (!version || !entry) return null;
  const quotes = entry.kind === 'answer' ? [...entry.citations, ...entry.notCovered] : entry.closest ? [entry.closest] : [];
  const refs: ItemRef[] = entry.kind === 'answer' ? entry.citations : [];
  return {
    simulated,
    version,
    entry,
    literal: quotes.every((quote) => isLiteral(corpus, date, quote)),
    period: stablePeriod(corpus, refs, date),
    receipt: receiptFor(simulated.id, version.version),
  };
}
