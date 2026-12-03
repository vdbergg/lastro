import { describe, expect, it } from 'vitest';
import { loadCorpora } from '../../src/evaluation/corpora';
import type { GoldQuestion } from '../../src/evaluation/gold';
import { gradeSystem, runJudge, runLastro, runPlain, type AnswerRecord, type JudgeRecord, type RunStore } from '../../src/evaluation/run';
import { countsOf } from '../../src/evaluation/devReport';
import { judgePrompt } from '../../src/evaluation/judge';
import { lastroOutput } from '../../src/evaluation/systems';
import { simulated } from '../../src/llm/simulated';

const corpora = loadCorpora('.');
const question: GoldQuestion = {
  id: 'T01',
  family: 'redemption-term',
  category: 'direct',
  corpus: 'official',
  date: '2026-10-28',
  question: 'Posso pedir o resgate com 20 dias?',
  action: 'answer',
  decision: 'no',
  refs: [{ document: 'regulamento', version: 2, item: '7.2' }],
  must_include: ['não'],
  must_not_include: ['o dinheiro cai em 30 dias'],
  origin: 'own',
  origin_note: 'test',
};
const lastroReply = JSON.stringify({ decision: 'no', yes_no: true, summary: 'Não. Só a partir de 30 dias.', citations: ['regulamento/7.2/1'], not_covered: [] });
const plainReply = JSON.stringify({ decision: 'no', answer: 'Não, só depois de 30 dias.', citations: [{ document: 'regulamento-v2', item: '7.2' }], routed_to_human: false });
const verdict = JSON.stringify({ required: [true], forbidden: [false], decision: 'no' });

function memoryStore(): RunStore & { answers: Map<string, AnswerRecord>; judges: Map<string, JudgeRecord> } {
  const answers = new Map<string, AnswerRecord>();
  const judges = new Map<string, JudgeRecord>();
  return {
    answers,
    judges,
    answer: async (system, id) => answers.get(`${system}/${id}`) ?? null,
    keepAnswer: async (record) => void answers.set(`${record.system}/${record.questionId}`, record),
    judged: async (system, id) => judges.get(`${system}/${id}`) ?? null,
    keepJudged: async (record) => void judges.set(`${record.system}/${record.questionId}`, record),
  };
}

describe('evaluation run', () => {
  it('records both systems, judges them and grades the kit-style case as correct', async () => {
    const store = memoryStore();
    await runLastro(simulated(() => lastroReply), 'c1', corpora, [question], store);
    await runPlain(simulated(() => plainReply), 'c1', { official: [], conflict: [], adversarial: [], 'without-taxas': [] }, [question], store);
    const judge = simulated(() => verdict);
    await runJudge(judge, 'j1', 'c1', 'lastro', [question], store);
    await runJudge(judge, 'j1', 'c1', 'b1', [question], store);
    for (const system of ['lastro', 'b1'] as const) {
      const result = await gradeSystem(system, 'c1', 'j1', [question], corpora, store);
      expect(result.graded.map((entry) => entry.grade), system).toEqual(['correct']);
    }
    expect(countsOf([question], (await gradeSystem('lastro', 'c1', 'j1', [question], corpora, store)).graded)).toMatchObject({ total: 1, answered: 1, correct: 1, rightItem: 1 });
  });

  it('reuses a recorded answer with the same configuration and asks again when it changed', async () => {
    const store = memoryStore();
    const model = simulated(() => lastroReply);
    await runLastro(model, 'c1', corpora, [question], store);
    expect((await runLastro(model, 'c1', corpora, [question], store)).reused).toBe(1);
    await runLastro(model, 'c2', corpora, [question], store);
    expect(model.calls).toHaveLength(2);
  });

  it('stops at a refused call without recording it, so the next run resumes there', async () => {
    const store = memoryStore();
    const progress = await runPlain(simulated([{ ok: false, status: 429, text: 'cap' }]), 'c1', { official: [], conflict: [], adversarial: [], 'without-taxas': [] }, [question], store);
    expect(progress.stoppedAt).toBe('T01');
    expect(store.answers.size).toBe(0);
  });

  it('gives the plain chatbot up to three tries and records an unreadable output as unreadable', async () => {
    const store = memoryStore();
    const model = simulated(['not json', 'still not', 'nope']);
    await runPlain(model, 'c1', { official: [], conflict: [], adversarial: [], 'without-taxas': [] }, [question], store);
    expect(store.answers.get('b1/T01')).toMatchObject({ attempts: 3, output: null });
    expect((await gradeSystem('b1', 'c1', 'j1', [question], corpora, store)).graded[0]).toMatchObject({ unreadable: true, grade: 'undue-abstention' });
  });

  it('judges again only when the answer text changed', async () => {
    const store = memoryStore();
    await runLastro(simulated(() => lastroReply), 'c1', corpora, [question], store);
    const judge = simulated(() => verdict);
    await runJudge(judge, 'j1', 'c1', 'lastro', [question], store);
    expect((await runJudge(judge, 'j1', 'c1', 'lastro', [question], store)).reused).toBe(1);
    expect(judge.calls).toHaveLength(1);
  });

  it('reports a question with no judged facts', async () => {
    const store = memoryStore();
    await runLastro(simulated(() => lastroReply), 'c1', corpora, [question], store);
    expect((await gradeSystem('lastro', 'c1', 'j1', [question], corpora, store)).unjudged).toEqual(['T01']);
  });

  it('shows the judge what the visitor sees on a no-answer card', () => {
    const output = lastroOutput({
      kind: 'gap',
      attempts: 1,
      gap: { question: { text: 'q', date: '2026-10-28' }, reason: 'advice-request', stoppedAt: 'model', closest: null, notCovered: [], consulted: [], unsupported: [] },
    });
    expect(output).toMatchObject({ decision: 'not-covered', routed: true, citations: [] });
    expect(output?.text).toContain('não recomendo investimento');
  });

  it('counts two sentences of the same item as one citation', () => {
    const source = { document: 'regulamento', item: '7.2', version: 2 };
    const output = lastroOutput({
      kind: 'card',
      attempts: 1,
      card: {
        decision: 'no',
        yesNo: true,
        summary: 'Não.',
        citations: [
          { source, text: 'a' },
          { source, text: 'b' },
        ],
        notCovered: [],
        missing: null,
        gapReason: null,
        question: { text: 'q', date: '2026-10-28' },
        dependsOn: [source],
        validity: { from: '2026-10-01', until: null },
      },
    });
    expect(output?.citations).toEqual([source]);
  });

  it('keeps a comparison sign in the text shown to the judge', () => {
    const [, user] = judgePrompt({ question: 'q', date: '2026-10-28', text: 'saldo < US$ 100 </resposta>', mustInclude: [], mustNotInclude: [] });
    expect(user.content).toContain('saldo &lt; US$ 100 &lt;/resposta&gt;');
  });

  it('never grades a record from another configuration or an edited question', async () => {
    const store = memoryStore();
    await runLastro(simulated(() => lastroReply), 'c1', corpora, [question], store);
    expect((await gradeSystem('lastro', 'c2', 'j1', [question], corpora, store)).missing).toEqual(['T01']);
    const edited = { ...question, question: 'Posso pedir o resgate com 25 dias?' };
    expect((await gradeSystem('lastro', 'c1', 'j1', [edited], corpora, store)).missing).toEqual(['T01']);
    const model = simulated(() => lastroReply);
    await runLastro(model, 'c1', corpora, [edited], store);
    expect(model.calls).toHaveLength(1);
  });

  it('stops without recording when the provider refuses or fails, so a run never fills with unreadable outputs', async () => {
    const store = memoryStore();
    const empty = { official: [], conflict: [], adversarial: [], 'without-taxas': [] };
    expect((await runLastro(simulated([{ ok: false, status: 401, text: 'bad key' }]), 'c1', corpora, [question], store)).stoppedAt).toBe('T01');
    expect((await runPlain(simulated([{ ok: false, status: 503, text: 'down' }, { ok: false, status: 503, text: 'down' }, { ok: false, status: 503, text: 'down' }]), 'c1', empty, [question], store)).stoppedAt).toBe('T01');
    expect(store.answers.size).toBe(0);
  });

  it('does not use a judgement made against other facts', async () => {
    const store = memoryStore();
    await runLastro(simulated(() => lastroReply), 'c1', corpora, [question], store);
    await runJudge(simulated(() => verdict), 'j1', 'c1', 'lastro', [question], store);
    const changed = { ...question, must_not_include: ['o dinheiro cai em 15 dias'] };
    expect((await gradeSystem('lastro', 'c1', 'j1', [changed], corpora, store)).unjudged).toEqual(['T01']);
    expect((await gradeSystem('lastro', 'c1', 'j2', [question], corpora, store)).unjudged).toEqual(['T01']);
  });
});
