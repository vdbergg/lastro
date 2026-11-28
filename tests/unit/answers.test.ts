import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDocument } from '../../src/domain/corpus';
import { findSimulated, isLiteral, resolve, simulatedById } from '../../src/web/answers/resolve';
import { simulatedAnswers } from '../../src/web/answers/simulated';
import { highlight } from '../../src/web/highlight';

const corpus = readdirSync('corpus/documents').map((name) => parseDocument(name, readFileSync(join('corpus/documents', name), 'utf8')));

describe('simulated answers', () => {
  it('quote every passage literally from the version they belong to', () => {
    for (const simulated of simulatedAnswers) {
      for (const [number, entry] of Object.entries(simulated.versions)) {
        const version = corpus.find((candidate) => candidate.document === simulated.document && candidate.version === Number(number))!;
        const quotes = entry.kind === 'answer' ? [...entry.citations, ...entry.notCovered] : entry.closest ? [entry.closest] : [];
        for (const quote of quotes) expect(isLiteral(corpus, version.validFrom!, quote), `${simulated.id} v${number} ${quote.text}`).toBe(true);
      }
    }
  });

  it('cover every version of the document they follow', () => {
    for (const simulated of simulatedAnswers) {
      const versions = corpus.filter((candidate) => candidate.document === simulated.document).map((candidate) => candidate.version);
      expect(Object.keys(simulated.versions).map(Number).toSorted()).toEqual(versions.toSorted());
    }
  });
});

describe('resolving a simulated answer by date', () => {
  const redemption = simulatedById('a7k2');

  it.each([
    ['2026-09-15', 1, 'no'],
    ['2026-10-28', 2, 'no'],
    ['2027-01-02', 3, 'yes'],
  ])('on %s uses version %i and answers %s', (date, version, decision) => {
    const resolved = resolve(corpus, redemption, date)!;
    expect(resolved.version.version).toBe(version);
    expect(resolved.entry.kind === 'answer' && resolved.entry.decision).toBe(decision);
    expect(resolved.literal).toBe(true);
  });

  it('takes validity from the cited items, not from the answer text', () => {
    expect(resolve(corpus, redemption, '2026-10-28')!.period).toEqual({ from: '2026-10-01', until: '2026-12-31' });
  });

  it('has no answer about transfers before the rule existed, and answers after', () => {
    expect(resolve(corpus, simulatedById('q9m4'), '2026-09-15')!.entry.kind).toBe('gap');
    expect(resolve(corpus, simulatedById('q9m4'), '2026-10-28')!.entry.kind).toBe('answer');
  });

  it('flags a quote that is not literal in the version in force', () => {
    const tampered = { ...redemption, versions: { ...redemption.versions, 2: { ...redemption.versions[2], citations: [{ document: 'regulamento', item: '7.2', text: 'a partir de 10 dias' }] } } };
    expect(resolve(corpus, tampered as typeof redemption, '2026-10-28')!.literal).toBe(false);
  });

  it('gives each version of an answer its own stable receipt', () => {
    const october = resolve(corpus, redemption, '2026-10-28')!.receipt;
    expect(october).toMatch(/^R-[0-9A-Z]{5}$/);
    expect(resolve(corpus, redemption, '2026-11-20')!.receipt).toBe(october);
    expect(resolve(corpus, redemption, '2026-09-15')!.receipt).not.toBe(october);
  });

  it('returns nothing on a date with no version of the document', () => {
    expect(resolve(corpus, simulatedById('p3x8'), '2026-09-15')).toBeNull();
  });
});

describe('matching a typed question', () => {
  it.each([
    'Posso pedir o resgate 20 dias depois de investir?',
    'posso pedir o RESGATE 20 dias depois de investir',
    'Can I request a redemption 20 days after investing?',
  ])('finds %s', (question) => {
    expect(findSimulated(question)?.id).toBe('a7k2');
  });

  it('finds nothing for other questions', () => {
    expect(findSimulated('Qual o câmbio usado?')).toBeNull();
  });

  it('falls back to the first example for an unknown id', () => {
    expect(simulatedById('nope').id).toBe('a7k2');
  });
});

describe('highlight', () => {
  it('marks every quoted passage inside the item text', () => {
    expect(highlight('A b. C d. E f.', ['C d.', 'A b.'])).toEqual([
      { text: 'A b.', marked: true },
      { text: ' ', marked: false },
      { text: 'C d.', marked: true },
      { text: ' E f.', marked: false },
    ]);
  });

  it('ignores passages that are not in the text and merges overlaps', () => {
    expect(highlight('abcdef', ['zz', 'bcd', 'cde'])).toEqual([
      { text: 'a', marked: false },
      { text: 'bcd', marked: true },
      { text: 'e', marked: true },
      { text: 'f', marked: false },
    ]);
  });
});
