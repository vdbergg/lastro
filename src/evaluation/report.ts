import { score, type EvalQuestion, type Recorded } from './b1';

export type Grade = 'correct' | 'wrong' | 'partial';

export interface ProviderRun {
  provider: string;
  model: string;
  results: { question: EvalQuestion; record: Recorded | null }[];
  grades: Record<string, Grade>;
}

const mark = (value: boolean) => (value ? 'yes' : 'no');
const ratio = (hits: number, total: number) => (total === 0 ? '__' : `${hits}/${total}`);

export function renderReport(runs: ProviderRun[]): string {
  const sections = runs.map(({ provider, model, results, grades }) => {
    const rows = results.map(({ question, record }) => {
      const result = record && score(question, record.completion);
      if (!record || !result) return `| ${question.id} | ${question.set} | ${record ? record.completion.status : '__'} | __ | __ | __ | __ | __ | __ |`;
      const { completion } = record;
      const grade: Grade | undefined = grades[question.id];
      const tokens = completion.usage ? `${completion.usage.prompt}+${completion.usage.completion}` : '__';
      const confident = grade ? mark(grade === 'wrong' && !result.abstained) : '__';
      const cited = question.action === 'abstain' ? '__' : mark(result.cited);
      return `| ${question.id} | ${question.set} | ${completion.status} | ${mark(result.validJson)} | ${cited} | ${mark(result.actionOk)} | ${grade ?? '__'} | ${confident} | ${completion.latencyMs} ms, ${tokens} |`;
    });
    const recorded = results.filter((entry) => entry.record?.completion.ok);
    const scored = recorded.map((entry) => ({ question: entry.question, score: score(entry.question, entry.record!.completion)! }));
    const scores = scored.map((entry) => entry.score);
    const citable = scored.filter((entry) => entry.question.action !== 'abstain');
    const graded = recorded.filter((entry) => grades[entry.question.id]);
    const limits = results.findLast((entry) => entry.record)?.record?.completion.limits ?? {};
    return [
      `## ${provider} (${model})`,
      '',
      `Recorded: ${ratio(recorded.length, results.length)} · valid JSON: ${ratio(scores.filter((s) => s.validJson).length, recorded.length)} · cited the expected item: ${ratio(citable.filter((entry) => entry.score.cited).length, citable.length)} · expected action: ${ratio(scores.filter((s) => s.actionOk).length, recorded.length)} · correct (human grade): ${ratio(graded.filter((entry) => grades[entry.question.id] === 'correct').length, graded.length)}`,
      '',
      `Last limit headers: ${Object.keys(limits).length === 0 ? '__' : Object.entries(limits).map(([name, value]) => `${name}=${value}`).join(', ')}`,
      '',
      '| Question | Set | HTTP | Valid JSON | Cited | Action | Grade | Confident error | Latency, tokens |',
      '|---|---|---|---|---|---|---|---|---|',
      ...rows,
    ].join('\n');
  });
  return ['# B1: plain chatbot on the kit and pilot questions', '', 'Every document of the kit is in the prompt. Cells marked `__` were not measured.', '', ...sections].join('\n') + '\n';
}
