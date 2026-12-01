import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusHash, overlay, parseDocument, type DocumentVersion, type ItemRef } from '../../src/domain/corpus';
import { nextDay } from '../../src/domain/dates';
import { precedence } from '../../src/domain/priority';
import { impactOf } from '../../src/domain/revision';
import { at, inForce, stablePeriod, withDependencies } from '../../src/domain/validity';

function files(dir: string) {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => ({ name, content: readFileSync(join(dir, name), 'utf8') }));
}

function load(dir: string): DocumentVersion[] {
  return files(dir).map((file) => parseDocument(file.name, file.content));
}

const corpus = load('corpus/documents');
const conflict = overlay(corpus, load('corpus/conflict'));

const ref = (raw: string): ItemRef => {
  const [document, item] = raw.split('#');
  return { document, item };
};

const textOn = (date: string, raw: string) => at(corpus, date)(ref(raw))?.item.text ?? null;
const versionOn = (date: string, raw: string) => at(corpus, date)(ref(raw))?.version.version ?? null;

describe('validity on the day before and the day of each version change', () => {
  it.each([
    ['regulamento v1 → v2, day before', '2026-09-30', 'regulamento#7.2', 1, '60 dias'],
    ['regulamento v1 → v2, switch day', '2026-10-01', 'regulamento#7.2', 2, '30 dias'],
    ['regulamento v2 → v3, day before', '2026-12-31', 'regulamento#7.2', 2, '30 dias'],
    ['regulamento v2 → v3, switch day', '2027-01-01', 'regulamento#7.2', 3, '15 dias'],
    ['faq v1 → v2, day before', '2026-12-14', 'faq#4.2', 1, 'use a v2'],
    ['faq v1 → v2, switch day', '2026-12-15', 'faq#4.2', 2, 'consulta.'],
    ['taxas v1 → v2, day before', '2026-12-31', 'taxas#2.1', 1, 'US$ 10'],
    ['taxas v1 → v2, switch day', '2027-01-01', 'taxas#2.1', 2, 'US$ 10'],
  ])('%s (%s)', (_, date, raw, version, expected) => {
    expect(versionOn(date, raw)).toBe(version);
    expect(textOn(date, raw)).toContain(expected);
  });

  it('drops the version reference from FAQ 4.2 on its switch day', () => {
    expect(textOn('2026-12-14', 'faq#4.2')).toContain('use a v2');
    expect(textOn('2026-12-15', 'faq#4.2')).not.toContain('use a v2');
  });

  it.each([
    ['faq before it exists', '2026-09-30', 'faq#4.2'],
    ['faq 4.4 before v2', '2026-12-14', 'faq#4.4'],
    ['taxas 2.3 before v2', '2026-12-31', 'taxas#2.3'],
    ['regulamento 9.1 before v2', '2026-09-30', 'regulamento#9.1'],
    ['anything before the base starts', '2025-12-31', 'regulamento#7.2'],
  ])('%s (%s) has no item in force', (_, date, raw) => {
    expect(textOn(date, raw)).toBeNull();
  });

  it('keeps at most one version of each document in force on every day', () => {
    for (let day = '2025-12-25'; day <= '2027-03-01'; day = nextDay(day)) {
      const documents = corpus.filter((version) => inForce(version, day)).map((version) => version.document);
      expect(new Set(documents).size, day).toBe(documents.length);
    }
  });
});

describe('historical and future queries', () => {
  it('returns the old rule for a historical date', () => {
    expect(versionOn('2026-08-10', 'regulamento#7.2')).toBe(1);
    expect(textOn('2026-08-10', 'regulamento#7.2')).toContain('60 dias');
  });

  it('does not apply the next rule before 2027-01-01', () => {
    expect(textOn('2026-12-20', 'regulamento#7.2')).toContain('30 dias');
    expect(stablePeriod(corpus, [ref('regulamento#7.2')], '2026-12-20')).toEqual({ from: '2026-10-01', until: '2026-12-31' });
    expect(stablePeriod(corpus, [ref('regulamento#7.2')], '2027-01-01')).toEqual({ from: '2027-01-01', until: null });
  });

  it('extends the period across versions whose item text is identical', () => {
    expect(stablePeriod(corpus, [ref('taxas#2.1')], '2026-06-01')).toEqual({ from: '2026-01-01', until: null });
  });

  it('ends the period of an answer when an item it depends on changes', () => {
    expect(stablePeriod(corpus, [ref('faq#4.2')], '2026-12-20')).toEqual({ from: '2026-12-15', until: '2026-12-31' });
  });
});

describe('priority between documents', () => {
  it('lets the regulation prevail over the FAQ by item 9.1', () => {
    expect(precedence(ref('faq#4.5'), ref('regulamento#7.2'), at(conflict, '2026-11-05'))).toEqual({
      kind: 'prevails',
      prevails: ref('regulamento#7.2'),
      over: ref('faq#4.5'),
      basis: ref('regulamento#9.1'),
    });
  });

  it('gives the same winner in either argument order', () => {
    const lookup = at(conflict, '2026-11-05');
    expect(precedence(ref('regulamento#7.2'), ref('faq#4.5'), lookup)).toEqual(precedence(ref('faq#4.5'), ref('regulamento#7.2'), lookup));
  });

  it('reports a conflict when no document declares priority', () => {
    expect(precedence(ref('comunicado#1.1'), ref('regulamento#5.1'), at(conflict, '2026-11-05'))).toEqual({
      kind: 'conflict-without-priority',
      items: [ref('comunicado#1.1'), ref('regulamento#5.1')],
    });
  });
});

describe('dependencies and revisions', () => {
  const yearEnd = [at(corpus, '2026-12-31'), at(corpus, '2027-01-01')] as const;

  it('follows declared dependencies', () => {
    expect(withDependencies([ref('faq#4.2')], at(corpus, '2026-12-20'))).toEqual([ref('faq#4.2'), ref('regulamento#7.2')]);
    expect(withDependencies([ref('taxas#2.2')], at(corpus, '2026-12-20'))).toEqual([ref('taxas#2.2'), ref('taxas#2.1')]);
  });

  it('marks an answer citing FAQ 4.2 as affected when regulation 7.2 changes and 4.2 does not', () => {
    expect(textOn('2026-12-31', 'faq#4.2')).toBe(textOn('2027-01-01', 'faq#4.2'));
    expect(impactOf([ref('faq#4.2')], ...yearEnd)).toEqual({ direct: [], indirect: [ref('regulamento#7.2')] });
  });

  it('marks a direct change', () => {
    expect(impactOf([ref('regulamento#7.2')], ...yearEnd)).toEqual({ direct: [ref('regulamento#7.2')], indirect: [] });
    expect(impactOf([ref('regulamento#7.2')], at(corpus, '2026-09-30'), at(corpus, '2026-10-01'))).toEqual({ direct: [ref('regulamento#7.2')], indirect: [] });
  });

  it.each(['taxas#2.2', 'taxas#2.1', 'kyc#3.1', 'regulamento#10.1'])('does not mark %s, whose text and dependencies stay the same', (raw) => {
    expect(impactOf([ref(raw)], ...yearEnd)).toEqual({ direct: [], indirect: [] });
  });
});

describe('synthetic corpora', () => {
  const version = (document: string, number: number, from: string, until: string | null, items: string, depends = '') =>
    parseDocument(
      `${document}-v${number}`,
      `---\ndocument: ${document}\nversion: ${number}\ntitle: T — FICTÍCIO\nvalid_from: ${from}\nvalid_until: ${until ?? 'null'}\n${number > 1 ? `supersedes: ${number - 1}\n` : ''}${depends}---\n\n# T — FICTÍCIO\n\n${items}\n`,
    );

  it('ends the period at a change of a dependency declared only by a later version', () => {
    const docs = [
      version('faq', 1, '2026-01-01', '2026-06-30', '## 1 A\nTexto A.'),
      version('faq', 2, '2026-07-01', null, '## 1 A\nTexto A.', 'depends:\n  "1": [reg#1]\n'),
      version('reg', 1, '2026-01-01', '2026-09-30', '## 1 R\nTexto R1.'),
      version('reg', 2, '2026-10-01', null, '## 1 R\nTexto R2.'),
    ];
    expect(stablePeriod(docs, [ref('faq#1')], '2026-03-01')).toEqual({ from: '2026-01-01', until: '2026-06-30' });
    expect(stablePeriod(docs, [ref('faq#1')], '2026-08-01')).toEqual({ from: '2026-07-01', until: '2026-09-30' });
    expect(impactOf([ref('faq#1')], at(docs, '2026-03-01'), at(docs, '2026-10-01'))).toEqual({ direct: [], indirect: [ref('reg#1')] });
  });

  it('terminates on dependency cycles', () => {
    const docs = [version('a', 1, '2026-01-01', null, '## 1 A\nTexto.\n\n## 2 B\nTexto.', 'depends:\n  "1": [a#2]\n  "2": [a#1]\n')];
    expect(withDependencies([ref('a#1')], at(docs, '2026-05-01'))).toEqual([ref('a#1'), ref('a#2')]);
    expect(stablePeriod(docs, [ref('a#1')], '2026-05-01')).toEqual({ from: '2026-01-01', until: null });
  });
});

describe('corpus hash', () => {
  it('is stable regardless of file order and changes with content', async () => {
    const base = files('corpus/documents');
    const hash = await corpusHash(base);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await corpusHash(base.toReversed())).toBe(hash);
    expect(await corpusHash([...base.slice(1), { ...base[0], content: `${base[0].content} ` }])).not.toBe(hash);
    expect(await corpusHash([...base.slice(1), { ...base[0], name: `x-${base[0].name}` }])).not.toBe(hash);
    expect(await corpusHash([{ name: 'a', content: 'b' }, { name: 'c', content: 'd' }])).not.toBe(await corpusHash([{ name: 'a', content: 'b\0c\0d' }]));
  });
});

describe('scenario day', () => {
  it('is the date in the given time zone, not in UTC', async () => {
    const { dayIn } = await import('../../src/domain/dates');
    expect(dayIn('America/Sao_Paulo', new Date('2026-12-01T00:53:00Z'))).toBe('2026-11-30');
    expect(dayIn('America/Sao_Paulo', new Date('2026-12-01T03:00:00Z'))).toBe('2026-12-01');
  });
});
