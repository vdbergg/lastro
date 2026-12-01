import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDocument } from '../../src/domain/corpus';
import { rehearse, upcoming } from '../../src/rehearsal/rehearse';
import { controlsByProposal, probesFor, referenceProbes } from '../../src/web/answers/probes';

const corpus = readdirSync('corpus/documents')
  .filter((name) => name.endsWith('.md'))
  .map((name) => parseDocument(name, readFileSync(join('corpus/documents', name), 'utf8')));
const version = (document: string, number: number) => corpus.find((candidate) => candidate.document === document && candidate.version === number)!;
const flagged = (outcomes: { probe: { id: string }; changes: unknown[] }[]) => outcomes.filter((outcome) => outcome.changes.length > 0).map((outcome) => outcome.probe.id);

describe('rehearsal of the next rule', () => {
  it('lists the next versions after a date, earliest first', () => {
    expect(upcoming(corpus, '2026-11-30').map((next) => `${next.document}-v${next.version}`)).toEqual(['faq-v2', 'regulamento-v3', 'taxas-v2']);
    expect(upcoming(corpus, '2027-01-01')).toEqual([]);
  });

  it('flags the direct and the indirect control and leaves the independent one alone', () => {
    const outcomes = rehearse(corpus, version('regulamento', 3), controlsByProposal['regulamento-v3']);
    expect(outcomes.map(({ probe, changes }) => [probe.kind, changes.map((change) => `${change.link} ${change.ref.document}#${change.ref.item}`)])).toEqual([
      ['direct', ['direct regulamento#7.2']],
      ['indirect', ['indirect regulamento#7.2']],
      ['independent', []],
    ]);
    const [direct] = outcomes[0].changes;
    expect([direct.before?.version.version, direct.after?.version.version]).toEqual([2, 3]);
  });

  it('changes only what the proposal changes, and a new item counts as a change', () => {
    const changed = rehearse(corpus, version('regulamento', 3), referenceProbes).flatMap((outcome) => outcome.changes.map((change) => change.ref.document));
    expect(new Set(changed)).toEqual(new Set(['regulamento']));
    const fees = rehearse(corpus, version('taxas', 2), referenceProbes).filter((outcome) => outcome.changes.length > 0);
    expect(fees.map((outcome) => outcome.probe.id)).toEqual(['D03', 'D20']);
    expect(fees.flatMap((outcome) => outcome.changes.map((change) => [change.ref.item, change.before, change.after?.version.version]))).toEqual([
      ['2.3', null, 2],
      ['2.3', null, 2],
    ]);
  });

  it('runs over the official reference questions and flags the ones that cite the redemption window', () => {
    const outcomes = rehearse(corpus, version('regulamento', 3), referenceProbes);
    expect(outcomes.length).toBe(referenceProbes.length);
    expect(referenceProbes.map((probe) => probe.id)).not.toContain('P09');
    expect(new Set(referenceProbes.map((probe) => probe.question)).size).toBe(referenceProbes.length);
    expect(flagged(outcomes)).toEqual(expect.arrayContaining(['Q01', 'Q02', 'Q03']));
    expect(flagged(outcomes)).not.toContain('Q04');
  });

  it('leaves out questions tied to a named past date, keeps the ones that name the new rule, and marks abstentions', () => {
    const regulation = version('regulamento', 3);
    const kept = probesFor(regulation).map((probe) => probe.id);
    for (const id of ['P19', 'P12', 'D10']) expect(kept).not.toContain(id);
    for (const id of ['D09', 'D39']) expect(kept).toContain(id);
    expect(flagged(rehearse(corpus, regulation, probesFor(regulation)))).toEqual(expect.arrayContaining(['D09', 'D39']));
    expect(referenceProbes.find((probe) => probe.id === 'D19')?.abstains).toBe(true);
    expect(referenceProbes.find((probe) => probe.id === 'D05')?.abstains).toBe(false);
  });
});
