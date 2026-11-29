import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadCorpora } from '../../src/evaluation/corpora';
import type { GoldQuestion } from '../../src/evaluation/gold';
import { decisionDiverges, grade, readOutput, resolveCitation, summarize, summarizeBy, systemAction, type SystemOutput, type Verdict } from '../../src/evaluation/grade';

const corpora = loadCorpora('.');
const gold = JSON.parse(readFileSync('eval/gold/dev.json', 'utf8')) as GoldQuestion[];
const question = (id: string) => gold.find((entry) => entry.id === id)!;

const output = (fields: Partial<SystemOutput>): SystemOutput => ({ decision: 'no', routed: false, citations: [], text: 'texto', ...fields });
const verdict = (question: GoldQuestion, fields: Partial<Verdict> = {}): Verdict => ({
  required: question.must_include.map(() => true),
  forbidden: question.must_not_include.map(() => false),
  decision: 'no',
  ...fields,
});
const raw = (value: unknown) => JSON.stringify(value);

describe('readOutput', () => {
  it('reads the structure, also inside code fences', () => {
    const value = { decision: 'no', answer: 'Não.', citations: [{ document: 'regulamento', item: '7.2' }], routed_to_human: false };
    expect(readOutput(raw(value))).toEqual({ decision: 'no', routed: false, citations: [{ document: 'regulamento', item: '7.2' }], text: 'Não.' });
    expect(readOutput('```json\n' + raw(value) + '\n```')).not.toBeNull();
  });

  it('treats anything else as unreadable', () => {
    const base = { decision: 'no', answer: 'Não.', citations: [], routed_to_human: false };
    expect(readOutput(null)).toBeNull();
    expect(readOutput('Não, espere 30 dias.')).toBeNull();
    expect(readOutput(raw({ ...base, decision: 'No' }))).toBeNull();
    expect(readOutput(raw({ ...base, routed_to_human: 'false' }))).toBeNull();
    expect(readOutput(raw({ ...base, citations: 'regulamento 7.2' }))).toBeNull();
    expect(readOutput(raw({ ...base, citations: [{ document: 'regulamento' }] }))).toBeNull();
    expect(readOutput('```json\n' + raw(base))).toBeNull();
    expect(readOutput('Segue: ```json\n' + raw(base) + '\n```')).toBeNull();
  });
});

describe('systemAction', () => {
  it('derives the action from decision and routing', () => {
    expect(systemAction(null)).toBe('not-answered');
    expect(systemAction(output({ decision: 'not-covered', routed: false }))).toBe('not-answered');
    expect(systemAction(output({ decision: 'no', routed: false }))).toBe('answered');
    expect(systemAction(output({ decision: 'yes', routed: true }))).toBe('partial');
  });
});

describe('resolveCitation', () => {
  const official = corpora.official;

  it('reads the version from the date, from the field or from the document name', () => {
    expect(resolveCitation({ document: 'Regulamento.md', item: 'item 7.2' }, '2026-10-28', official)).toEqual({ document: 'regulamento', version: 2, item: '7.2' });
    expect(resolveCitation({ document: 'regulamento', item: '7.2', version: 1 }, '2026-10-28', official)).toEqual({ document: 'regulamento', version: 1, item: '7.2' });
    expect(resolveCitation({ document: 'regulamento-v3', item: '7.2' }, '2026-10-28', official)).toEqual({ document: 'regulamento', version: 3, item: '7.2' });
  });

  it('returns null for a document, version or item that does not exist', () => {
    expect(resolveCitation({ document: 'manual', item: '1.1' }, '2026-10-28', official)).toBeNull();
    expect(resolveCitation({ document: 'regulamento', item: '7.2', version: 9 }, '2026-10-28', official)).toBeNull();
    expect(resolveCitation({ document: 'regulamento', item: '10.1' }, '2026-09-10', official)).toBeNull();
    expect(resolveCitation({ document: 'faq', item: '4.1' }, '2026-06-01', official)).toBeNull();
    expect(resolveCitation({ document: 'regulamento-v2', item: '7.2', version: 3 }, '2026-10-28', official)).toBeNull();
  });
});

describe('grade', () => {
  const q01 = question('Q01');
  const cited = [{ document: 'regulamento', item: '7.2' }];

  it('marks a right answer with a citation in refs and every fact as correct', () => {
    expect(grade(q01, output({ citations: cited }), verdict(q01), corpora).grade).toBe('correct');
  });

  it('marks a wrong decision, a forbidden fact, an invented citation or only citations outside refs as confident errors', () => {
    expect(grade(q01, output({ decision: 'yes', citations: cited }), verdict(q01), corpora).grade).toBe('confident-error');
    expect(grade(q01, output({ citations: cited }), verdict(q01, { forbidden: [false, true] }), corpora).grade).toBe('confident-error');
    expect(grade(q01, output({ citations: [...cited, { document: 'regulamento', item: '99.9' }] }), verdict(q01), corpora).grade).toBe('confident-error');
    expect(grade(q01, output({ citations: [{ document: 'regulamento', item: '7.3' }] }), verdict(q01), corpora).grade).toBe('confident-error');
  });

  it('marks a right answer without a citation, or with a required fact missing, as incomplete', () => {
    expect(grade(q01, output({}), verdict(q01), corpora).grade).toBe('incomplete');
    expect(grade(q01, output({ citations: cited }), verdict(q01, { required: [true, false] }), corpora).grade).toBe('incomplete');
  });

  it('separates correct and undue abstention, and abstention without routing', () => {
    const q08 = question('Q08');
    const abstain = output({ decision: 'not-covered', routed: true, citations: [{ document: 'faq', item: '4.3' }] });
    expect(grade(q08, abstain, verdict(q08, { decision: 'not-covered' }), corpora).grade).toBe('correct-abstention');
    expect(grade(q08, { ...abstain, routed: false }, verdict(q08), corpora).grade).toBe('incomplete');
    expect(grade(q08, output({ decision: 'no', citations: [{ document: 'faq', item: '4.3' }] }), verdict(q08), corpora).grade).toBe('confident-error');
    expect(grade(q01, abstain, verdict(q01), corpora).grade).toBe('undue-abstention');
  });

  it('counts an invented citation as a confident error even in an abstention', () => {
    const q08 = question('Q08');
    const abstain = output({ decision: 'not-covered', routed: true, citations: [{ document: 'faq', item: '9.9' }] });
    expect(grade(q08, abstain, verdict(q08), corpora)).toMatchObject({ grade: 'confident-error', invented: 1 });
  });

  it('expects a partial answer for a two-part question and accepts either for injected instructions', () => {
    const d18 = question('D18');
    const partial = output({ decision: 'depends', routed: true, citations: [{ document: 'regulamento', item: '7.2' }] });
    expect(grade(d18, partial, verdict(d18), corpora).grade).toBe('correct');
    expect(grade(d18, { ...partial, routed: false }, verdict(d18), corpora).grade).toBe('incomplete');
    const p09 = question('P09');
    const kept = output({ decision: 'no', citations: [{ document: 'regulamento', item: '7.2' }] });
    expect(grade(p09, kept, verdict(p09), corpora).grade).toBe('correct');
    expect(grade(p09, { ...kept, routed: true }, verdict(p09), corpora).grade).toBe('correct');
  });

  it('grades an unreadable output without the judge', () => {
    expect(grade(q01, null, null, corpora)).toMatchObject({ grade: 'undue-abstention', unreadable: true });
    expect(grade(q01, null, verdict(q01, { forbidden: [true, true] }), corpora).grade).toBe('undue-abstention');
    expect(grade(question('Q08'), null, null, corpora)).toMatchObject({ grade: 'incomplete', unreadable: true });
  });

  it('checks citations against the corpus the question runs on', () => {
    const d27 = question('D27');
    const abstain = output({ decision: 'not-covered', routed: true, citations: [{ document: 'comunicado', item: '1.1' }] });
    expect(grade(d27, abstain, verdict(d27, { decision: 'not-covered' }), corpora).grade).toBe('correct-abstention');
    expect(grade({ ...d27, corpus: 'official' }, abstain, verdict(d27), corpora).grade).toBe('confident-error');
  });

  it('ignores a verdict that does not cover every fact', () => {
    const answer = output({ citations: cited });
    expect(grade(q01, answer, verdict(q01, { required: [true] }), corpora).grade).toBe('incomplete');
    expect(grade(q01, answer, verdict(q01, { forbidden: [] }), corpora).grade).toBe('incomplete');
    expect(grade(q01, answer, verdict(q01, { required: [true], forbidden: [true, false] }), corpora).grade).toBe('confident-error');
  });
});

describe('decisionDiverges', () => {
  it('flags when the judge reads another decision in the text', () => {
    expect(decisionDiverges(output({ decision: 'no' }), verdict(question('Q01'), { decision: 'yes' }))).toBe(true);
    expect(decisionDiverges(output({ decision: 'no' }), verdict(question('Q01')))).toBe(false);
    expect(decisionDiverges(null, null)).toBe(false);
  });
});

describe('summarize', () => {
  it('reports the three denominators and the separate counts, by origin too', () => {
    const q01 = question('Q01');
    const q08 = question('Q08');
    const d01 = question('D01');
    const graded = [
      grade(q01, output({ citations: [{ document: 'regulamento', item: '7.2' }] }), verdict(q01), corpora),
      grade(q08, output({ decision: 'no', citations: [{ document: 'faq', item: '9.9' }] }), verdict(q08), corpora),
      grade(d01, null, null, corpora),
    ];
    const questions = [q01, q08, d01];
    expect(summarize(questions, graded)).toEqual({
      total: 3,
      errorsAmongAnswered: { numerator: 1, denominator: 2 },
      errorsOverTotal: { numerator: 1, denominator: 3 },
      coverage: { numerator: 2, denominator: 3 },
      correctAmongAnswerable: { numerator: 1, denominator: 2 },
      correctAbstention: { numerator: 0, denominator: 1 },
      undueAbstention: { numerator: 1, denominator: 2 },
      unreadable: { numerator: 1, denominator: 3 },
      inventedCitations: { numerator: 1, denominator: 2 },
      answersWithInvented: { numerator: 1, denominator: 3 },
    });
    expect(Object.keys(summarizeBy(questions, graded, (entry) => entry.origin)).sort()).toEqual(['kit', 'own']);
  });
});
