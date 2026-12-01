import type { IsoDate } from '../domain/corpus';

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
