import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDocument } from '../../src/domain/corpus';
import { at } from '../../src/domain/validity';
import { renderControlReport, runControls, scoreControls, type ControlRow } from '../../src/evaluation/rehearsal';
import { controlsByProposal } from '../../src/web/answers/probes';

const corpus = readdirSync('corpus/documents')
  .filter((name) => name.endsWith('.md'))
  .map((name) => parseDocument(name, readFileSync(join('corpus/documents', name), 'utf8')));

describe('FAQ revision that fills a gap', () => {
  it('leaves the statement question without an answer before 15/12/2026 and answers it from that day', () => {
    const statement = { document: 'faq', item: '4.4' };
    expect(at(corpus, '2026-12-14')(statement)).toBeNull();
    expect(at(corpus, '2026-12-15')(statement)?.item.text).toContain('extrato');
    const gold = JSON.parse(readFileSync('eval/gold/dev.json', 'utf8')) as { id: string; question: string; date: string; action: string }[];
    const same = gold.filter((question) => question.question === 'Como eu peço o extrato das minhas cotas?');
    expect(same.map(({ date, action }) => [date, action])).toEqual([
      ['2026-12-14', 'abstain'],
      ['2026-12-15', 'answer'],
    ]);
  });
});

describe('planted rehearsal controls', () => {
  const rows = runControls(corpus, controlsByProposal);

  it('detects every planted change and raises no false alarm', () => {
    expect(scoreControls(rows)).toEqual({ detected: 3, planted: 3, falseAlarms: 0, holds: 2 });
    expect(rows.map(({ control, flagged }) => [control.id, flagged])).toEqual([
      ['control-direct', true],
      ['control-indirect', true],
      ['control-independent', false],
      ['control-gap', true],
      ['control-independent-faq', false],
    ]);
  });

  it('counts misses and false alarms when the flags are wrong', () => {
    const inverted: ControlRow[] = rows.map((row) => ({ ...row, flagged: !row.flagged }));
    expect(scoreControls(inverted)).toEqual({ detected: 0, planted: 3, falseAlarms: 2, holds: 2 });
  });

  it('writes the counts with numerator and denominator', () => {
    const report = renderControlReport(rows);
    expect(report).toContain('Planted changes detected: 3 of 3');
    expect(report).toContain('False alarms on controls that must not change: 0 of 2');
  });
});
