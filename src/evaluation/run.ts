import { answerQuestion, limited, type Outcome } from '../answering/answer';
import type { DocumentVersion } from '../domain/corpus';
import type { Provider } from '../llm/provider';
import { buildPrompt, type KitDocument } from './b1';
import type { CorpusName, GoldQuestion } from './gold';
import { grade, readOutput, summarize, type Graded, type SystemOutput, type Verdict } from './grade';
import { judgePrompt, readVerdict } from './judge';
import { lastroOutput } from './systems';

export type SystemName = 'lastro' | 'b1';

export interface AnswerRecord {
  system: SystemName;
  questionId: string;
  provider: string;
  model: string;
  config: string;
  question: string;
  date: string;
  recordedAt: string;
  attempts: number;
  output: SystemOutput | null;
  raw: string[];
  outcome?: Outcome;
}

export interface JudgeRecord {
  system: SystemName;
  questionId: string;
  provider: string;
  model: string;
  config: string;
  text: string;
  mustInclude: string[];
  mustNotInclude: string[];
  recordedAt: string;
  verdict: Verdict | null;
  raw: string[];
}

export interface RunStore {
  answer(system: SystemName, id: string): Promise<AnswerRecord | null>;
  keepAnswer(record: AnswerRecord): Promise<void>;
  judged(system: SystemName, id: string): Promise<JudgeRecord | null>;
  keepJudged(record: JudgeRecord): Promise<void>;
}

export interface Progress {
  called: number;
  reused: number;
  stoppedAt: string | null;
}

const ATTEMPTS = 3;
const now = () => new Date().toISOString();

export const current = (record: AnswerRecord | null, config: string, question: GoldQuestion): record is AnswerRecord =>
  record !== null && record.config === config && record.question === question.question && record.date === question.date;

const sameFacts = (record: JudgeRecord, question: GoldQuestion) =>
  JSON.stringify([record.mustInclude, record.mustNotInclude]) === JSON.stringify([question.must_include, question.must_not_include]);

export async function runLastro(provider: Provider, config: string, corpora: Record<CorpusName, DocumentVersion[]>, questions: GoldQuestion[], store: RunStore): Promise<Progress> {
  const progress: Progress = { called: 0, reused: 0, stoppedAt: null };
  for (const question of questions) {
    if (current(await store.answer('lastro', question.id), config, question)) {
      progress.reused += 1;
      continue;
    }
    const outcome = await answerQuestion(provider, corpora[question.corpus], { text: question.question, date: question.date }, 'pt-BR');
    if (limited(outcome) || (outcome.kind === 'failed' && outcome.reason.startsWith('provider status'))) {
      progress.stoppedAt = question.id;
      break;
    }
    progress.called += 1;
    await store.keepAnswer({
      system: 'lastro',
      questionId: question.id,
      provider: provider.id,
      model: provider.model,
      config,
      question: question.question,
      date: question.date,
      recordedAt: now(),
      attempts: outcome.attempts,
      output: lastroOutput(outcome),
      raw: [],
      outcome,
    });
  }
  return progress;
}

export async function runPlain(provider: Provider, config: string, documents: Record<CorpusName, KitDocument[]>, questions: GoldQuestion[], store: RunStore): Promise<Progress> {
  const progress: Progress = { called: 0, reused: 0, stoppedAt: null };
  for (const question of questions) {
    if (current(await store.answer('b1', question.id), config, question)) {
      progress.reused += 1;
      continue;
    }
    const raw: string[] = [];
    let output: SystemOutput | null = null;
    let attempts = 0;
    let reached = true;
    while (attempts < ATTEMPTS && output === null) {
      attempts += 1;
      const completion = await provider.complete(buildPrompt(documents[question.corpus], question));
      reached = completion.ok;
      if (completion.status === 429) break;
      raw.push(completion.text);
      output = completion.ok ? readOutput(completion.text) : null;
    }
    if (output === null && !reached) {
      progress.stoppedAt = question.id;
      break;
    }
    progress.called += 1;
    await store.keepAnswer({ system: 'b1', questionId: question.id, provider: provider.id, model: provider.model, config, question: question.question, date: question.date, recordedAt: now(), attempts, output, raw });
  }
  return progress;
}

export async function runJudge(provider: Provider, config: string, answerConfig: string, system: SystemName, questions: GoldQuestion[], store: RunStore): Promise<Progress> {
  const progress: Progress = { called: 0, reused: 0, stoppedAt: null };
  for (const question of questions) {
    const record = await store.answer(system, question.id);
    if (!current(record, answerConfig, question) || !record.output) continue;
    const { output } = record;
    const previous = await store.judged(system, question.id);
    if (previous?.verdict && previous.config === config && previous.text === output.text && sameFacts(previous, question)) {
      progress.reused += 1;
      continue;
    }
    const input = { question: question.question, date: question.date, text: output.text, mustInclude: question.must_include, mustNotInclude: question.must_not_include };
    const raw: string[] = [];
    let verdict: Verdict | null = null;
    let refused = false;
    for (let attempt = 1; attempt <= ATTEMPTS && verdict === null; attempt += 1) {
      const completion = await provider.complete(judgePrompt(input));
      if (!completion.ok && (completion.status === 0 || completion.status >= 400)) {
        refused = true;
        break;
      }
      raw.push(completion.text);
      verdict = completion.ok ? readVerdict(completion.text, input) : null;
    }
    if (refused && verdict === null) {
      progress.stoppedAt = question.id;
      break;
    }
    progress.called += 1;
    await store.keepJudged({
      system,
      questionId: question.id,
      provider: provider.id,
      model: provider.model,
      config,
      text: output.text,
      mustInclude: question.must_include,
      mustNotInclude: question.must_not_include,
      recordedAt: now(),
      verdict,
      raw,
    });
  }
  return progress;
}

export interface SystemResult {
  graded: Graded[];
  missing: string[];
  unjudged: string[];
  provider: string | null;
  model: string | null;
}

export async function gradeSystem(
  system: SystemName,
  config: string,
  judgeConfig: string,
  questions: GoldQuestion[],
  corpora: Record<CorpusName, DocumentVersion[]>,
  store: RunStore,
): Promise<SystemResult> {
  const result: SystemResult = { graded: [], missing: [], unjudged: [], provider: null, model: null };
  for (const question of questions) {
    const record = await store.answer(system, question.id);
    if (!current(record, config, question)) {
      result.missing.push(question.id);
      continue;
    }
    result.provider ??= record.provider;
    result.model ??= record.model;
    const judged = record.output ? await store.judged(system, question.id) : null;
    const verdict = judged && judged.config === judgeConfig && judged.text === record.output?.text && sameFacts(judged, question) ? judged.verdict : null;
    if (record.output && !verdict) result.unjudged.push(question.id);
    result.graded.push(grade(question, record.output, verdict, corpora));
  }
  return result;
}

export { summarize };
