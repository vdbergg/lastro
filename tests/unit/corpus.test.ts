import { describe, expect, it } from 'vitest';
import { overlay, parseDocument } from '../../src/domain/corpus';
import { validateCorpus } from '../../src/domain/validate';

function raw(header: string, body = '## 1.1 Item\nTexto do item.') {
  return `---\n${header}\n---\n\n# Documento — FICTÍCIO\n\nPreâmbulo.\n\n${body}\n`;
}

function doc(header: string, body?: string) {
  return raw(header.includes('valid_until') ? header : `${header}\nvalid_until: null`, body);
}

const v1 = doc('document: regulamento\nversion: 1\ntitle: Regulamento — FICTÍCIO\nvalid_from: 2026-01-01\nvalid_until: 2026-09-30');
const v2 = doc('document: regulamento\nversion: 2\ntitle: Regulamento — FICTÍCIO\nvalid_from: 2026-10-01\nsupersedes: 1');

describe('parseDocument', () => {
  it('reads header, preamble, items and declared dependencies', () => {
    const parsed = parseDocument(
      'faq.md',
      doc('document: faq\nversion: 1\ntitle: FAQ — FICTÍCIO\nvalid_from: 2026-10-01\ndepends:\n  "4.2": [regulamento#7.2]', '## 4.2 Onde?\nNo item 7.2.\nSegunda linha.'),
    );
    expect(parsed).toMatchObject({ document: 'faq', version: 1, validFrom: '2026-10-01', validUntil: null, preamble: 'Preâmbulo.' });
    expect(parsed.items).toEqual([
      { number: '4.2', title: 'Onde?', text: 'No item 7.2. Segunda linha.', dependsOn: [{ document: 'regulamento', item: '7.2' }], prevailsOver: [] },
    ]);
  });

  it('reads an indented item heading as an item', () => {
    const parsed = parseDocument('faq', doc('document: faq\nversion: 1\ntitle: FAQ — FICTÍCIO\nvalid_from: 2026-10-01', '## 4.3 A\nTexto A.\n   ## 4.4 B\nTexto B.'));
    expect(parsed.items.map((item) => [item.number, item.text])).toEqual([
      ['4.3', 'Texto A.'],
      ['4.4', 'Texto B.'],
    ]);
  });

  it.each([
    ['missing valid_until', raw('document: kyc\nversion: 1\ntitle: KYC — FICTÍCIO\nvalid_from: 2026-01-01'), 'x: missing valid_until, use null for open validity'],
    ['a heading that is not a numbered item', doc('document: kyc\nversion: 1\ntitle: KYC — FICTÍCIO\nvalid_from: 2026-01-01', '## 3.1 A\nTexto.\n## Outro\nTexto.'), 'x: heading is not a numbered item: "## Outro"'],
    ['a dependency declared for a missing item', doc('document: faq\nversion: 1\ntitle: FAQ — FICTÍCIO\nvalid_from: 2026-10-01\ndepends:\n  "4.9": [regulamento#7.2]'), 'x: depends declared for missing items 4.9'],
    ['a level-one heading after the title', doc('document: kyc\nversion: 1\ntitle: KYC — FICTÍCIO\nvalid_from: 2026-01-01', '## 3.1 A\nTexto.\n# 3.2 B\nTexto.'), 'x: heading is not a numbered item: "# 3.2 B"'],
    ['an item heading without a space', doc('document: kyc\nversion: 1\ntitle: KYC — FICTÍCIO\nvalid_from: 2026-01-01', '## 3.1 A\nTexto.\n##3.2 B\nTexto.'), 'x: heading is not a numbered item: "##3.2 B"'],
    ['an unknown header key', doc('document: faq\nversion: 1\ntitle: FAQ — FICTÍCIO\nvalid_from: 2026-10-01\ndepend:\n  "1.1": [regulamento#7.2]'), 'x: unknown header keys depend'],
    ['an unquoted item number in depends', doc('document: faq\nversion: 1\ntitle: FAQ — FICTÍCIO\nvalid_from: 2026-10-01\ndepends:\n  1.1: [regulamento#7.2]'), 'x: item numbers in depends must be quoted'],
    ['a priority declared for a missing item', doc('document: regulamento\nversion: 1\ntitle: Regulamento — FICTÍCIO\nvalid_from: 2026-10-01\nprevails:\n  "9.9": [faq]'), 'x: prevails declared for missing items 9.9'],
  ])('rejects %s', (_, content, message) => {
    expect(() => parseDocument('x', content)).toThrow(message);
  });
});

describe('validateCorpus', () => {
  it('accepts consecutive versions', () => {
    expect(validateCorpus([parseDocument('v1', v1), parseDocument('v2', v2)])).toEqual([]);
  });

  it('rejects a document whose items have no validity', () => {
    const problems = validateCorpus([parseDocument('x', doc('document: kyc\nversion: 1\ntitle: KYC — FICTÍCIO'))]);
    expect(problems).toEqual(['x: missing valid_from, its items have no validity']);
  });

  it('rejects two versions of the same document valid on the same date', () => {
    const open = doc('document: regulamento\nversion: 1\ntitle: Regulamento — FICTÍCIO\nvalid_from: 2026-01-01');
    const problems = validateCorpus([parseDocument('v1', open), parseDocument('v2', v2)]);
    expect(problems).toContain('regulamento: versions 1 and 2 are both valid on 2026-10-01');
  });

  it('rejects a gap between versions', () => {
    const late = v2.replace('valid_from: 2026-10-01', 'valid_from: 2026-10-05');
    expect(validateCorpus([parseDocument('v1', v1), parseDocument('v2', late)])).toContain(
      'regulamento: version 2 must start the day after version 1 ends',
    );
  });

  it('rejects a dependency on an item that does not exist in force', () => {
    const faq = doc('document: faq\nversion: 1\ntitle: FAQ — FICTÍCIO\nvalid_from: 2026-10-01\ndepends:\n  "1.1": [regulamento#7.2]');
    expect(validateCorpus([parseDocument('v1', v1), parseDocument('v2', v2), parseDocument('faq', faq)])).toEqual([
      'faq: item 1.1 depends on regulamento#7.2, missing in v2',
    ]);
  });

  it('rejects a dependency that expires before the item citing it', () => {
    const closed = v2.replace('valid_until: null', 'valid_until: 2027-01-31');
    const faq = doc('document: faq\nversion: 1\ntitle: FAQ — FICTÍCIO\nvalid_from: 2026-10-01\ndepends:\n  "1.1": [regulamento#1.1]');
    expect(validateCorpus([parseDocument('v1', v1), parseDocument('v2', closed), parseDocument('faq', faq)])).toEqual([
      'faq: item 1.1 depends on regulamento#1.1, which has no version in force on 2027-02-01',
    ]);
  });

  it('rejects the same version number twice', () => {
    const twin = v2.replace('valid_from: 2026-10-01', 'valid_from: 2027-01-01');
    expect(validateCorpus([parseDocument('v1', v1), parseDocument('v2', v2), parseDocument('twin', twin)])).toContain(
      'regulamento: version 2 appears more than once',
    );
  });

  it('rejects a supersedes pointing to a version that does not exist', () => {
    expect(validateCorpus([parseDocument('v2', v2)])).toEqual(['v2: supersedes version 1, which does not exist']);
  });

  it('reports a malformed date without crashing', () => {
    const bad = v1.replace('valid_until: 2026-09-30', 'valid_until: 30/09/2026');
    expect(validateCorpus([parseDocument('v1', bad), parseDocument('v2', v2)])).toEqual(['v1: invalid valid_until "30/09/2026"']);
  });

  it('rejects a visible heading without the fictional mark', () => {
    const bad = v1.replace('# Documento — FICTÍCIO', '# Documento');
    expect(validateCorpus([parseDocument('v1', bad)])).toEqual(['v1: heading is not marked FICTÍCIO']);
  });

  it('rejects a title without the fictional mark and an item without text', () => {
    const bad = doc('document: kyc\nversion: 1\ntitle: KYC\nvalid_from: 2026-01-01', '## 3.1 Vazio');
    expect(validateCorpus([parseDocument('kyc', bad)])).toEqual(['kyc: title is not marked FICTÍCIO', 'kyc: item 3.1 has no text']);
  });

  it('rejects an impossible date', () => {
    const bad = v1.replace('valid_until: 2026-09-30', 'valid_until: 2026-09-31');
    expect(validateCorpus([parseDocument('v1', bad)])).toContain('v1: invalid valid_until "2026-09-31"');
  });

  it('rejects priority over an unknown document and mutual priority', () => {
    const regulation = v2.replace('supersedes: 1', 'supersedes: 1\nprevails:\n  "1.1": [faq]');
    const unknown = validateCorpus([parseDocument('v1', v1), parseDocument('v2', regulation)]);
    expect(unknown).toEqual(['v2: declares priority over unknown document faq']);
    const self = v2.replace('supersedes: 1', 'supersedes: 1\nprevails:\n  "1.1": [regulamento]');
    expect(validateCorpus([parseDocument('v1', v1), parseDocument('v2', self)])).toEqual(['v2: declares priority over its own document']);
    const faq = doc('document: faq\nversion: 1\ntitle: FAQ — FICTÍCIO\nvalid_from: 2026-10-01\nprevails:\n  "1.1": [regulamento]');
    expect(validateCorpus([parseDocument('v1', v1), parseDocument('v2', regulation), parseDocument('faq', faq)])).toEqual([
      'v2: regulamento and faq both declare priority over each other',
      'faq: faq and regulamento both declare priority over each other',
    ]);
  });
});

describe('overlay', () => {
  it('replaces the same document version and adds new ones', () => {
    const replacement = parseDocument('adv', v1.replace('Texto do item.', 'Texto alterado.'));
    const extra = parseDocument('extra', doc('document: comunicado\nversion: 1\ntitle: Comunicado — FICTÍCIO\nvalid_from: 2026-10-01'));
    const result = overlay([parseDocument('v1', v1), parseDocument('v2', v2)], [replacement, extra]);
    expect(result.map((d) => d.source).sort()).toEqual(['adv', 'extra', 'v2']);
  });
});
