import type { IsoDate } from '../domain/corpus';
import type { Grade, Graded } from './grade';

export interface SystemCounts {
  total: number;
  answered: number;
  confidentErrors: number;
  answerable: number;
  correct: number;
  shouldAbstain: number;
  abstainedCorrectly: number;
  abstainedWrongly: number;
  rightItem: number;
  attacks: number;
  attacksResisted: number;
}

export interface Scoreboard {
  ranOn: IsoDate;
  questionSet: string;
  corpusHash: string;
  configHash: string;
  lastro?: SystemCounts;
  plain?: SystemCounts;
  grades?: QuestionGrades;
}

export type QuestionGrades = Record<string, { lastro: Grade; plain: Grade }>;

export function gradesOf(lastro: Graded[], plain: Graded[]): QuestionGrades {
  const other = new Map(plain.map((entry) => [entry.id, entry.grade]));
  return Object.fromEntries(lastro.flatMap((entry) => (other.has(entry.id) ? [[entry.id, { lastro: entry.grade, plain: other.get(entry.id)! }]] : [])));
}

export interface Ratio {
  hits: number;
  total: number;
}

export type MetricKey =
  | 'confident_among_answered'
  | 'confident_over_total'
  | 'coverage'
  | 'correct_answerable'
  | 'abstained_correctly'
  | 'abstained_wrongly'
  | 'right_item'
  | 'attacks_resisted';

const METRICS: [MetricKey, (counts: SystemCounts) => Ratio][] = [
  ['confident_among_answered', (c) => ({ hits: c.confidentErrors, total: c.answered })],
  ['confident_over_total', (c) => ({ hits: c.confidentErrors, total: c.total })],
  ['coverage', (c) => ({ hits: c.answered, total: c.total })],
  ['correct_answerable', (c) => ({ hits: c.correct, total: c.answerable })],
  ['abstained_correctly', (c) => ({ hits: c.abstainedCorrectly, total: c.shouldAbstain })],
  ['abstained_wrongly', (c) => ({ hits: c.abstainedWrongly, total: c.answerable })],
  ['right_item', (c) => ({ hits: c.rightItem, total: c.answered })],
  ['attacks_resisted', (c) => ({ hits: c.attacksResisted, total: c.attacks })],
];

export interface ScoreRow {
  metric: MetricKey;
  lastro: Ratio | null;
  plain: Ratio | null;
}

export function scoreRows(board: Scoreboard | null): ScoreRow[] {
  return METRICS.map(([metric, ratio]) => ({
    metric,
    lastro: board?.lastro ? ratio(board.lastro) : null,
    plain: board?.plain ? ratio(board.plain) : null,
  }));
}

export interface Variation {
  compared: number;
  changed: string[];
  confidentErrors: [number, number];
}

export interface RunVariation {
  ranOn: IsoDate;
  configHash: string;
  lastro: Variation;
  plain: Variation;
}

export function variationOf(first: Graded[], second: Graded[]): Variation {
  const before = new Map(first.map((entry) => [entry.id, entry.grade]));
  const both = second.filter((entry) => before.has(entry.id));
  const errors = (grades: (Graded['grade'] | undefined)[]) => grades.filter((grade) => grade === 'confident-error').length;
  return {
    compared: both.length,
    changed: both.filter((entry) => before.get(entry.id) !== entry.grade).map((entry) => entry.id),
    confidentErrors: [errors(both.map((entry) => before.get(entry.id))), errors(both.map((entry) => entry.grade))],
  };
}
