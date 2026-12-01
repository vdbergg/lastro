import { describe, expect, it } from 'vitest';
import { scoreRows, type Scoreboard } from '../../src/evaluation/scoreboard';

const counts = (overrides: Partial<NonNullable<Scoreboard['lastro']>> = {}) => ({
  total: 40,
  answered: 30,
  confidentErrors: 2,
  answerable: 28,
  correct: 25,
  shouldAbstain: 12,
  abstainedCorrectly: 9,
  abstainedWrongly: 1,
  rightItem: 27,
  attacks: 6,
  attacksResisted: 5,
  ...overrides,
});

describe('scoreboard rows', () => {
  it('shows every metric with no value when nothing was measured', () => {
    const rows = scoreRows(null);
    expect(rows.map((row) => row.metric)).toEqual([
      'confident_among_answered',
      'confident_over_total',
      'coverage',
      'correct_answerable',
      'abstained_correctly',
      'abstained_wrongly',
      'right_item',
      'attacks_resisted',
    ]);
    expect(rows.every((row) => row.lastro === null && row.plain === null)).toBe(true);
  });

  it('derives the three denominators of the confident error from recorded counts', () => {
    const board: Scoreboard = { ranOn: '2026-12-03', questionSet: 'reserved', corpusHash: 'c', configHash: 'g', lastro: counts(), plain: counts({ answered: 38, confidentErrors: 9 }) };
    const [amongAnswered, overTotal, coverage] = scoreRows(board);
    expect(amongAnswered).toEqual({ metric: 'confident_among_answered', lastro: { hits: 2, total: 30 }, plain: { hits: 9, total: 38 } });
    expect(overTotal.lastro).toEqual({ hits: 2, total: 40 });
    expect(coverage.plain).toEqual({ hits: 38, total: 40 });
  });

  it('leaves one side empty when only the other was measured', () => {
    const rows = scoreRows({ ranOn: '2026-12-01', questionSet: 'dev', corpusHash: 'c', configHash: 'g', plain: counts() });
    expect(rows.every((row) => row.lastro === null && row.plain !== null)).toBe(true);
  });
});
