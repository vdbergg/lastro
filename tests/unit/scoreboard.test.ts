import { describe, expect, it } from 'vitest';
import type { Graded } from '../../src/evaluation/grade';
import { gradesOf, scoreRows, variationOf, type Scoreboard } from '../../src/evaluation/scoreboard';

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

const graded = (id: string, grade: Graded['grade']): Graded => ({ id, grade, action: 'answered', unreadable: false, citations: 1, invented: 0, inRefs: 1 });

describe('variation between two runs', () => {
  it('lists the questions whose grade changed and counts confident errors in each run', () => {
    const first = [graded('D01', 'correct'), graded('D02', 'confident-error'), graded('D03', 'undue-abstention')];
    const second = [graded('D01', 'confident-error'), graded('D02', 'confident-error'), graded('D03', 'correct')];
    expect(variationOf(first, second)).toEqual({ compared: 3, changed: ['D01', 'D03'], confidentErrors: [1, 2] });
  });

  it('compares only the questions graded in both runs', () => {
    const first = [graded('D01', 'confident-error'), graded('D02', 'correct')];
    const second = [graded('D02', 'correct'), graded('D04', 'confident-error')];
    expect(variationOf(first, second)).toEqual({ compared: 1, changed: [], confidentErrors: [0, 0] });
  });
});

describe('grade of each question', () => {
  it('pairs the two systems by question and leaves out a question only one of them has', () => {
    const lastro = [graded('Q10', 'correct'), graded('P11', 'confident-error')];
    const plain = [graded('P11', 'correct'), graded('Q10', 'confident-error'), graded('D01', 'correct')];
    expect(gradesOf(lastro, plain)).toEqual({ Q10: { lastro: 'correct', plain: 'confident-error' }, P11: { lastro: 'confident-error', plain: 'correct' } });
  });
});
