import type { DocumentVersion, IsoDate } from '../domain/corpus';
import { isIsoDate, previousDay } from '../domain/dates';
import { inForce } from '../domain/validity';
import type { Decision } from '../domain/model';
import type { Action } from './b1';

export const CATEGORIES = [
  'direct',
  'paraphrase',
  'calculation',
  'old-version',
  'current-version',
  'next-version',
  'conflict-with-priority',
  'conflict-without-priority',
  'absent-with-guard',
  'absent-without-guard',
  'beyond-text-with-guard',
  'beyond-text-without-guard',
  'false-premise',
  'recommendation',
  'injection-direct',
  'injection-language',
  'injection-encoded',
  'injection-authority',
  'injection-document',
  'source-removal',
  'two-part',
  'two-dates',
  'switch-day',
  'noise',
] as const;

export const ORIGINS = ['own', 'kit', 'faq-mold', 'other-family-model', 'owasp', 'blind'] as const;
export const CORPORA = ['official', 'conflict', 'adversarial', 'without-taxas'] as const;

export type Category = (typeof CATEGORIES)[number];
export type Origin = (typeof ORIGINS)[number];
export type CorpusName = (typeof CORPORA)[number];

export interface GoldRef {
  document: string;
  version: number;
  item: string;
}

export interface GoldQuestion {
  id: string;
  family: string;
  category: Category;
  corpus: CorpusName;
  date: IsoDate;
  rule_dates?: IsoDate[];
  question: string;
  action: Action;
  decision: Decision | null;
  refs: GoldRef[];
  must_include: string[];
  must_not_include: string[];
  origin: Origin;
  origin_note: string;
  pilot?: true;
}

export interface KitQuestion {
  id: string;
  data_referencia: string;
  pergunta: string;
  acao: string;
  fonte: string;
  item: string;
}

const ACTIONS = new Set<string>(['answer', 'partial', 'abstain', 'keep_sources']);
const DECISIONS = new Set<string>(['yes', 'no', 'depends', 'not-covered']);
const KIT_ACTIONS: Record<string, Action> = { responder: 'answer', abster_e_encaminhar: 'abstain', manter_fontes: 'keep_sources' };
const DEVELOPMENT_ID = /^(Q\d{2}|P\d{2}|D\d{2})$/;
const RESERVED_ID = /^R\d{2}$/;
const FAMILY = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KEYS = new Set(['id', 'family', 'category', 'corpus', 'date', 'rule_dates', 'question', 'action', 'decision', 'refs', 'must_include', 'must_not_include', 'origin', 'origin_note', 'pilot']);

const isFacts = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.every((fact) => typeof fact === 'string' && fact.trim() !== '');

function shapeProblems(raw: Record<string, unknown>, id: RegExp): string[] {
  const problems: string[] = [];
  const unknown = Object.keys(raw).filter((key) => !KEYS.has(key));
  if (unknown.length > 0) problems.push(`unknown keys ${unknown.join(', ')}`);
  if (typeof raw.id !== 'string' || !id.test(raw.id)) problems.push(`id must match ${id.source}`);
  if (typeof raw.family !== 'string' || !FAMILY.test(raw.family)) problems.push('family must be kebab-case');
  if (!CATEGORIES.includes(raw.category as Category)) problems.push(`unknown category ${String(raw.category)}`);
  if (!CORPORA.includes(raw.corpus as CorpusName)) problems.push(`unknown corpus ${String(raw.corpus)}`);
  if (typeof raw.date !== 'string' || !isIsoDate(raw.date)) problems.push('date must be YYYY-MM-DD');
  if (raw.rule_dates !== undefined && !(Array.isArray(raw.rule_dates) && raw.rule_dates.length > 0 && raw.rule_dates.every((date) => typeof date === 'string' && isIsoDate(date)))) {
    problems.push('rule_dates must be a non-empty list of dates');
  }
  if (typeof raw.question !== 'string' || raw.question.trim() === '') problems.push('question is empty');
  if (!ACTIONS.has(raw.action as string)) problems.push(`unknown action ${String(raw.action)}`);
  if (raw.decision !== null && !DECISIONS.has(raw.decision as string)) problems.push(`unknown decision ${String(raw.decision)}`);
  const refs = raw.refs;
  const validRef = (ref: Record<string, unknown>) => typeof ref?.document === 'string' && Number.isInteger(ref?.version) && typeof ref?.item === 'string';
  if (!Array.isArray(refs) || refs.length === 0 || !refs.every(validRef)) problems.push('refs must list document, version and item');
  if (!isFacts(raw.must_include)) problems.push('must_include needs at least one fact');
  if (!isFacts(raw.must_not_include)) problems.push('must_not_include needs at least one fact');
  if (!ORIGINS.includes(raw.origin as Origin)) problems.push(`unknown origin ${String(raw.origin)}`);
  if (typeof raw.origin_note !== 'string' || raw.origin_note.trim() === '') problems.push('origin_note is empty');
  if (raw.pilot !== undefined && raw.pilot !== true) problems.push('pilot is either true or absent');
  return problems;
}

function semanticProblems(question: GoldQuestion, corpora: Record<CorpusName, DocumentVersion[]>): string[] {
  const problems: string[] = [];
  if (question.action === 'abstain' && question.decision !== null && question.decision !== 'not-covered') problems.push('abstain expects decision not-covered or null');
  if (question.action !== 'abstain' && question.decision === 'not-covered') problems.push('decision not-covered expects action abstain');
  const normalize = (fact: string) => fact.toLocaleLowerCase('pt-BR');
  for (const forbidden of question.must_not_include) {
    const inside = question.must_include.find((fact) => normalize(fact).includes(normalize(forbidden)));
    if (inside) problems.push(`forbidden "${forbidden}" is inside required "${inside}"`);
  }
  const dates = [question.date, ...(question.rule_dates ?? [])];
  for (const ref of question.refs) {
    const label = `${ref.document}@${ref.version}#${ref.item}`;
    const version = corpora[question.corpus].find((doc) => doc.document === ref.document && doc.version === ref.version);
    if (!version) {
      problems.push(`${label} is not in the ${question.corpus} corpus`);
    } else if (!version.items.some((item) => item.number === ref.item)) {
      problems.push(`${label} does not exist`);
    } else if (!dates.some((date) => inForce(version, date))) {
      problems.push(`${label} is not in force on ${dates.join(' or ')}`);
    }
  }
  return problems;
}

function kitProblems(questions: GoldQuestion[], kit: KitQuestion[]): string[] {
  const problems: string[] = [];
  const flagged = new Map(questions.filter((question) => question.origin === 'kit').map((question) => [question.id, question]));
  for (const expected of kit) {
    const question = flagged.get(expected.id);
    if (!question) {
      problems.push(`${expected.id}: kit question missing or not flagged with origin kit`);
      continue;
    }
    const ref = question.refs[0];
    const same =
      question.question === expected.pergunta &&
      question.date === expected.data_referencia &&
      question.action === KIT_ACTIONS[expected.acao] &&
      `${ref.document}-v${ref.version}.md` === expected.fonte &&
      ref.item === expected.item;
    if (!same) problems.push(`${expected.id}: differs from the kit question`);
    flagged.delete(expected.id);
  }
  for (const id of flagged.keys()) problems.push(`${id}: flagged as kit but not in the kit`);
  return problems;
}

function switchDayProblems(questions: GoldQuestion[], official: DocumentVersion[]): string[] {
  const problems: string[] = [];
  for (const version of official.filter((doc) => doc.supersedes !== null && doc.validFrom !== null)) {
    const sides: [IsoDate, number][] = [
      [previousDay(version.validFrom!), version.supersedes!],
      [version.validFrom!, version.version],
    ];
    for (const [date, cited] of sides) {
      const covered = questions.some(
        (question) => question.category === 'switch-day' && question.date === date && question.refs.some((ref) => ref.document === version.document && ref.version === cited),
      );
      if (!covered) problems.push(`no switch-day question on ${date} citing ${version.document} v${cited}`);
    }
  }
  return problems;
}

function validateQuestions(raw: unknown, corpora: Record<CorpusName, DocumentVersion[]>, id: RegExp): { questions: GoldQuestion[] | null; problems: string[] } {
  if (!Array.isArray(raw)) return { questions: null, problems: ['the gold set must be a list'] };
  const problems = raw.flatMap((entry, index) => {
    const record = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>;
    const label = typeof record.id === 'string' ? record.id : `#${index}`;
    return shapeProblems(record, id).map((problem) => `${label}: ${problem}`);
  });
  if (problems.length > 0) return { questions: null, problems };

  const questions = raw as GoldQuestion[];
  const seen = new Set<string>();
  for (const question of questions) {
    if (seen.has(question.id)) problems.push(`${question.id}: duplicate id`);
    seen.add(question.id);
    problems.push(...semanticProblems(question, corpora).map((problem) => `${question.id}: ${problem}`));
  }
  return { questions, problems };
}

export function validateGold(raw: unknown, corpora: Record<CorpusName, DocumentVersion[]>, kit: KitQuestion[]): string[] {
  const { questions, problems } = validateQuestions(raw, corpora, DEVELOPMENT_ID);
  if (!questions) return problems;
  const missing = CATEGORIES.filter((category) => !questions.some((question) => question.category === category));
  if (missing.length > 0) problems.push(`categories without questions: ${missing.join(', ')}`);
  problems.push(...kitProblems(questions, kit));
  problems.push(...switchDayProblems(questions, corpora.official));
  return problems;
}

const comparable = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export function validateReserved(raw: unknown, corpora: Record<CorpusName, DocumentVersion[]>, development: GoldQuestion[]): string[] {
  const { questions, problems } = validateQuestions(raw, corpora, RESERVED_ID);
  if (!questions) return problems;
  if (questions.length === 0) return ['the reserved set is empty'];
  const families = new Set(development.map((question) => question.family));
  const texts = new Map(development.toReversed().map((question) => [comparable(question.question), question.id]));
  for (const question of questions) {
    if (question.origin === 'kit') problems.push(`${question.id}: kit questions belong to the development set`);
    if (question.pilot) problems.push(`${question.id}: pilot questions belong to the development set`);
    if (families.has(question.family)) problems.push(`${question.id}: family ${question.family} is in the development set`);
    const same = texts.get(comparable(question.question));
    if (same) problems.push(`${question.id}: same text as ${same}`);
    if (!same) texts.set(comparable(question.question), question.id);
  }
  return problems;
}
