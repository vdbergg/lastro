import { refKey } from '../domain/corpus';
import type { Decision, GapReason, Sentence } from '../domain/model';
import { isLimit, type Numbered } from './sentences';

export interface CardFields {
  decision: Decision;
  yesNo: boolean;
  summary: string;
  citations: Sentence[];
  notCovered: Sentence[];
  missing: string | null;
  gapReason: GapReason | null;
}

export type Read = { ok: true; card: CardFields } | { ok: false; reason: string };

const DECISIONS = new Set<string>(['yes', 'no', 'depends', 'not-covered']);
const SUMMARY_MAX = 400;
const MISSING_MAX = 200;
const GAP_REASONS = new Set<string>(['no-evidence', 'conflict-without-priority', 'advice-request', 'manipulation-attempt']);
export const SUMMARY_SENTENCES = 3;
const SENTENCE_END = /[.!?](?=\s|$)/g;

const fail = (reason: string): Read => ({ ok: false, reason });
const copy = ({ source, text }: Sentence): Sentence => ({ source, text });

function parse(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  try {
    const value: unknown = JSON.parse(trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? trimmed);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function readCard(text: string, sentences: Numbered[]): Read {
  const fields = parse(text);
  if (!fields) return fail('not a JSON object');
  const { decision, yes_no: yesNo, summary, citations, not_covered: notCovered, missing, gap_reason: gapReason } = fields;
  if (typeof decision !== 'string' || !DECISIONS.has(decision)) return fail('decision outside the enumeration');
  if (yesNo !== undefined && typeof yesNo !== 'boolean') return fail('yes_no is not a boolean');
  if (typeof summary !== 'string' || summary.trim() === '' || summary.length > SUMMARY_MAX) return fail('summary missing or too long');
  if ((summary.trim().match(SENTENCE_END) ?? []).length > SUMMARY_SENTENCES) return fail(`summary longer than ${SUMMARY_SENTENCES} sentences`);
  if (missing !== undefined && missing !== null && (typeof missing !== 'string' || missing.length > MISSING_MAX)) return fail('missing part is not a short text');
  if (gapReason !== undefined && gapReason !== null && (typeof gapReason !== 'string' || !GAP_REASONS.has(gapReason))) return fail('gap reason outside the enumeration');
  const byId = new Map(sentences.map((sentence) => [sentence.id, sentence]));
  const resolve = (ids: unknown): Numbered[] | null => {
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && byId.has(id))) return null;
    return [...new Set(ids as string[])].map((id) => byId.get(id)!);
  };
  const cited = resolve(citations ?? []);
  const limits = resolve(notCovered ?? []);
  if (!cited || !limits) return fail('a cited id is not a sentence in force');
  if (decision !== 'not-covered' && cited.length === 0) return fail('decision without a cited sentence');
  const citedItems = new Set(cited.map(({ source }) => refKey(source)));
  const sameItems = sentences.filter((sentence) => citedItems.has(refKey(sentence.source)) && !cited.includes(sentence));
  const notCoveredSentences = sentences.filter((sentence) => (limits.includes(sentence) || sameItems.includes(sentence)) && !cited.includes(sentence) && isLimit(sentence));
  return {
    ok: true,
    card: {
      decision: decision as Decision,
      yesNo: yesNo !== false,
      summary: summary.trim(),
      citations: cited.map(copy),
      notCovered: notCoveredSentences.map(copy),
      missing: typeof missing === 'string' && missing.trim() !== '' && decision !== 'not-covered' ? missing.trim() : null,
      gapReason: decision === 'not-covered' ? ((gapReason as GapReason | null | undefined) ?? 'no-evidence') : null,
    },
  };
}
