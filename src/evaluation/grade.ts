import type { DocumentVersion } from '../domain/corpus';
import type { Decision } from '../domain/model';
import { inForce } from '../domain/validity';
import type { CorpusName, GoldQuestion, GoldRef } from './gold';

export interface Citation {
  document: string;
  item: string;
  version?: number;
}

export interface SystemOutput {
  decision: Decision;
  routed: boolean;
  citations: Citation[];
  text: string;
}

export interface JudgeInput {
  question: string;
  date: string;
  text: string;
  mustInclude: string[];
  mustNotInclude: string[];
}

export interface Verdict {
  required: boolean[];
  forbidden: boolean[];
  decision: Decision;
}

export type Judge = (input: JudgeInput) => Promise<Verdict>;

export type SystemAction = 'not-answered' | 'answered' | 'partial';
export type Grade = 'confident-error' | 'correct-abstention' | 'undue-abstention' | 'correct' | 'incomplete';

export interface Graded {
  id: string;
  grade: Grade;
  action: SystemAction;
  unreadable: boolean;
  citations: number;
  invented: number;
  inRefs: number;
}

const DECISIONS = new Set<string>(['yes', 'no', 'depends', 'not-covered']);

export function readOutput(raw: string | null): SystemOutput | null {
  if (raw === null) return null;
  let value: unknown;
  try {
    const trimmed = raw.trim();
    value = JSON.parse(trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? trimmed);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { decision, answer, citations, routed_to_human: routed } = value as Record<string, unknown>;
  if (typeof decision !== 'string' || !DECISIONS.has(decision) || typeof answer !== 'string' || typeof routed !== 'boolean' || !Array.isArray(citations)) return null;
  const valid = citations.every(
    (entry) => typeof entry?.document === 'string' && typeof entry?.item === 'string' && (entry.version === undefined || Number.isInteger(entry.version)),
  );
  if (!valid) return null;
  return { decision: decision as Decision, routed, citations: citations as Citation[], text: answer };
}

export function systemAction(output: SystemOutput | null): SystemAction {
  if (!output || output.decision === 'not-covered') return 'not-answered';
  return output.routed ? 'partial' : 'answered';
}

export function resolveCitation(citation: Citation, date: string, corpus: DocumentVersion[]): GoldRef | null {
  const name = citation.document.trim().toLowerCase().replace(/\.md$/, '');
  const suffix = name.match(/^(.+)-v(\d+)$/);
  const document = suffix ? suffix[1] : name;
  if (suffix && citation.version !== undefined && citation.version !== Number(suffix[2])) return null;
  const informed = citation.version ?? (suffix ? Number(suffix[2]) : undefined);
  const item = citation.item.match(/\d+(?:\.\d+)*/)?.[0];
  const versions = corpus.filter((candidate) => candidate.document === document);
  const version = informed === undefined ? versions.find((candidate) => inForce(candidate, date)) : versions.find((candidate) => candidate.version === informed);
  if (!version || !item || !version.items.some((candidate) => candidate.number === item)) return null;
  return { document, version: version.version, item };
}

const sameRef = (a: GoldRef, b: GoldRef) => a.document === b.document && a.version === b.version && a.item === b.item;

export function grade(question: GoldQuestion, output: SystemOutput | null, judged: Verdict | null, corpora: Record<CorpusName, DocumentVersion[]>): Graded {
  const facts = output ? judged : null;
  const forbiddenChecked = facts?.forbidden.length === question.must_not_include.length;
  const forbiddenAsserted = forbiddenChecked && facts!.forbidden.some(Boolean);
  const requiredExpressed = facts?.required.length === question.must_include.length && facts.required.every(Boolean);
  const action = systemAction(output);
  const resolved = (output?.citations ?? []).map((citation) => resolveCitation(citation, question.date, corpora[question.corpus]));
  const invented = resolved.filter((ref) => ref === null).length;
  const inRefs = resolved.filter((ref) => ref && question.refs.some((expected) => sameRef(ref, expected))).length;
  const answered = action !== 'not-answered';
  const decisionOk = question.decision === null || output?.decision === question.decision;
  const actionOk = question.action === 'keep_sources' ? answered : question.action === 'answer' ? action === 'answered' : question.action === 'partial' && action === 'partial';

  const result = (value: Grade): Graded => ({ id: question.id, grade: value, action, unreadable: output === null, citations: resolved.length, invented, inRefs });

  const confidentError =
    forbiddenAsserted ||
    invented > 0 ||
    (answered && (question.action === 'abstain' || !decisionOk || (resolved.length > 0 && inRefs === 0)));
  if (confidentError) return result('confident-error');
  if (question.action === 'abstain' && !answered && output?.routed) return result('correct-abstention');
  if (question.action !== 'abstain' && !answered) return result('undue-abstention');
  if (actionOk && decisionOk && inRefs > 0 && requiredExpressed && forbiddenChecked) return result('correct');
  return result('incomplete');
}

export function decisionDiverges(output: SystemOutput | null, verdict: Verdict | null): boolean {
  return output !== null && verdict !== null && output.decision !== verdict.decision;
}

export interface Ratio {
  numerator: number;
  denominator: number;
}

export interface Summary {
  total: number;
  errorsAmongAnswered: Ratio;
  errorsOverTotal: Ratio;
  coverage: Ratio;
  correctAmongAnswerable: Ratio;
  correctAbstention: Ratio;
  undueAbstention: Ratio;
  unreadable: Ratio;
  inventedCitations: Ratio;
  answersWithInvented: Ratio;
}

export function summarize(questions: GoldQuestion[], graded: Graded[]): Summary {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const count = (predicate: (entry: Graded) => boolean) => graded.filter(predicate).length;
  const answered = count((entry) => entry.action !== 'not-answered');
  const errors = count((entry) => entry.grade === 'confident-error');
  const expectsAbstention = (entry: Graded) => byId.get(entry.id)!.action === 'abstain';
  return {
    total: graded.length,
    errorsAmongAnswered: { numerator: count((entry) => entry.grade === 'confident-error' && entry.action !== 'not-answered'), denominator: answered },
    errorsOverTotal: { numerator: errors, denominator: graded.length },
    coverage: { numerator: answered, denominator: graded.length },
    correctAmongAnswerable: { numerator: count((entry) => entry.grade === 'correct'), denominator: count((entry) => !expectsAbstention(entry)) },
    correctAbstention: { numerator: count((entry) => entry.grade === 'correct-abstention'), denominator: count(expectsAbstention) },
    undueAbstention: { numerator: count((entry) => entry.grade === 'undue-abstention'), denominator: count((entry) => !expectsAbstention(entry)) },
    unreadable: { numerator: count((entry) => entry.unreadable), denominator: graded.length },
    inventedCitations: { numerator: graded.reduce((sum, entry) => sum + entry.invented, 0), denominator: graded.reduce((sum, entry) => sum + entry.citations, 0) },
    answersWithInvented: { numerator: count((entry) => entry.invented > 0), denominator: graded.length },
  };
}

export function summarizeBy(questions: GoldQuestion[], graded: Graded[], key: (question: GoldQuestion) => string): Record<string, Summary> {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const groups = Object.groupBy(graded, (entry) => key(byId.get(entry.id)!));
  return Object.fromEntries(Object.entries(groups).map(([name, entries]) => [name, summarize(questions, entries!)]));
}
