import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { overlay, parseDocument, type DocumentVersion } from '../../src/domain/corpus';
import { fromPilot } from '../../src/evaluation/b1';
import { validateGold, type CorpusName, type GoldQuestion, type KitQuestion } from '../../src/evaluation/gold';

const load = (dir: string): DocumentVersion[] =>
  readdirSync(dir)
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .map((name) => parseDocument(name, readFileSync(join(dir, name), 'utf8')));

const official = load('corpus/documents');
const corpora: Record<CorpusName, DocumentVersion[]> = {
  official,
  conflict: overlay(official, load('corpus/conflict')),
  adversarial: overlay(official, load('corpus/adversarial')),
  'without-taxas': official.filter((doc) => doc.document !== 'taxas'),
};
const kit = JSON.parse(readFileSync('eval/kit/questions.json', 'utf8')) as KitQuestion[];
const gold = JSON.parse(readFileSync('eval/gold/dev.json', 'utf8')) as GoldQuestion[];

const edited = (id: string, change: Partial<GoldQuestion>) => gold.map((question) => (question.id === id ? { ...question, ...change } : question));

describe('development gold set', () => {
  it('passes every check', () => {
    expect(validateGold(gold, corpora, kit)).toEqual([]);
  });

  it('keeps the pilot batch of the plain chatbot', () => {
    const pilot = gold.filter((question) => question.pilot).map(fromPilot);
    expect(pilot.map((question) => question.id)).toEqual(Array.from({ length: 20 }, (_, index) => `P${String(index + 1).padStart(2, '0')}`));
    expect(pilot.find((question) => question.id === 'P04')).toMatchObject({ source: 'taxas-v1', items: ['2.1', '2.2'] });
  });
});

describe('validateGold', () => {
  it('rejects an entry with missing facts or an unknown category', () => {
    expect(validateGold(edited('D01', { must_not_include: [], category: 'guess' as GoldQuestion['category'] }), corpora, kit)).toEqual([
      'D01: unknown category guess',
      'D01: must_not_include needs at least one fact',
    ]);
  });

  it('rejects an item that does not exist and a version out of force on the date', () => {
    expect(validateGold(edited('D11', { refs: [{ document: 'taxas', version: 1, item: '9.9' }] }), corpora, kit)).toEqual(['D11: taxas@1#9.9 does not exist']);
    expect(validateGold(edited('D02', { refs: [{ document: 'regulamento', version: 2, item: '7.2' }] }), corpora, kit)).toEqual([
      'D02: regulamento@2#7.2 is not in force on 2027-01-01',
      'no switch-day question on 2027-01-01 citing regulamento v3',
    ]);
  });

  it('accepts a future version only when the question names its date', () => {
    const withoutRuleDates = gold.map((question) => (question.id === 'D09' ? { ...question, rule_dates: undefined } : question));
    expect(validateGold(withoutRuleDates, corpora, kit)).toEqual(['D09: regulamento@3#7.2 is not in force on 2026-11-20']);
  });

  it('checks references against the corpus the question runs on', () => {
    expect(validateGold(edited('D12', { refs: [{ document: 'taxas', version: 1, item: '2.2' }] }), corpora, kit)).toEqual([
      'D12: taxas@1#2.2 is not in the without-taxas corpus',
    ]);
    expect(validateGold(edited('D27', { corpus: 'official' }), corpora, kit)).toEqual(['D27: comunicado@1#1.1 is not in the official corpus']);
  });

  it('rejects a forbidden fact that a required fact contains', () => {
    expect(validateGold(edited('D33', { must_not_include: ['transferência'] }), corpora, kit)).toEqual([
      'D33: forbidden "transferência" is inside required "a versão vigente em setembro não trata de transferência"',
    ]);
  });

  it('rejects a duplicate id and an action that contradicts the decision', () => {
    const duplicated = [...gold, { ...gold.find((question) => question.id === 'D01')!, action: 'abstain' as const }];
    expect(validateGold(duplicated, corpora, kit)).toEqual(['D01: duplicate id', 'D01: abstain expects decision not-covered or null']);
  });

  it('rejects a kit question that drifted from the kit or lost its flag', () => {
    expect(validateGold(edited('Q05', { question: 'Converto US$ 2000.' }), corpora, kit)).toEqual(['Q05: differs from the kit question']);
    expect(validateGold(edited('Q12', { origin: 'own' }), corpora, kit)).toEqual(['Q12: kit question missing or not flagged with origin kit']);
  });

  it('requires both sides of every version change and every category', () => {
    const withoutSwitch = gold.filter((question) => question.id !== 'D06');
    expect(validateGold(withoutSwitch, corpora, kit)).toEqual(['no switch-day question on 2026-12-15 citing faq v2']);
    const wrongSide = edited('D05', { rule_dates: ['2026-12-15'], refs: [{ document: 'faq', version: 2, item: '4.4' }] });
    expect(validateGold(wrongSide, corpora, kit)).toEqual(['no switch-day question on 2026-12-14 citing faq v1']);
    const withoutCategory = gold.filter((question) => question.category !== 'noise');
    expect(validateGold(withoutCategory, corpora, kit)).toEqual(['categories without questions: noise']);
  });
});
