import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDocument } from '../../src/domain/corpus';
import { changesSince } from '../../src/rehearsal/review';
import { givenAnswers } from '../../src/web/answers/given';

const corpus = readdirSync('corpus/documents')
  .filter((name) => name.endsWith('.md'))
  .map((name) => parseDocument(name, readFileSync(join('corpus/documents', name), 'utf8')));
const given = (id: string) => givenAnswers.find((answer) => answer.id === id)!;
const summary = (id: string, today: string) =>
  changesSince(corpus, given(id).cited, given(id).given, today).map(({ ref, link, before, after }) => ({
    item: `${ref.document}#${ref.item}`,
    link,
    from: before?.version.version ?? null,
    to: after?.version.version ?? null,
    since: after?.version.validFrom ?? null,
  }));

describe('review of answers already given', () => {
  it('marks the September kit answer as needing review in October, with the item that changed', () => {
    expect(summary('kit-q02', '2026-10-28')).toEqual([{ item: 'regulamento#7.2', link: 'direct', from: 1, to: 2, since: '2026-10-01' }]);
    const [change] = changesSince(corpus, given('kit-q02').cited, '2026-09-15', '2026-10-28');
    expect(change.before?.item.text).toContain('60 dias');
    expect(change.after?.item.text).toContain('30 dias');
  });

  it('keeps the fee answer intact as a control', () => {
    expect(summary('fixed-fee', '2026-10-28')).toEqual([]);
    expect(summary('fixed-fee', '2026-12-31')).toEqual([]);
  });

  it('flags nothing while the same version is still in force', () => {
    expect(summary('kit-q02', '2026-09-30')).toEqual([]);
  });

  it('flags an item reached only by reference when the item it points to changes', () => {
    expect(changesSince(corpus, [{ document: 'faq', item: '4.2' }], '2026-12-20', '2027-01-15')).toEqual([
      expect.objectContaining({ ref: { document: 'regulamento', item: '7.2' }, link: 'indirect' }),
    ]);
  });

  it('has an answer for every version a given answer can meet', () => {
    for (const answer of givenAnswers) {
      const versions = corpus.filter((version) => version.document === answer.cited[0].document).map((version) => version.version);
      expect(Object.keys(answer.byVersion).map(Number).sort()).toEqual(versions.sort());
    }
  });
});
