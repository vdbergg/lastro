import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { fromKit, fromPilot, run, type KitDocument, type Recorded, type Store } from '../src/evaluation/b1';
import type { GoldQuestion } from '../src/evaluation/gold';
import { diskLedger } from './call-ledger';
import { renderReport, type Grade, type ProviderRun } from '../src/evaluation/report';
import { callsPerDay as capFrom, utcDay, withBudget } from '../src/llm/budget';
import { providerConfig } from '../src/llm/catalog';
import { paced } from '../src/llm/pace';
import { openAiCompatible, type Provider } from '../src/llm/provider';

const { values } = parseArgs({
  options: {
    providers: { type: 'string', default: '' },
    live: { type: 'boolean', default: false },
    mock: { type: 'boolean', default: false },
  },
});

const RUNS = 'eval/runs/b1';
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

const documents: KitDocument[] = readdirSync('eval/kit')
  .filter((name) => name.endsWith('.md'))
  .sort()
  .map((name) => ({ name, content: readFileSync(join('eval/kit', name), 'utf8') }));
const questions = [...readJson<Parameters<typeof fromKit>[0][]>('eval/kit/questions.json').map(fromKit), ...readJson<GoldQuestion[]>('eval/gold/dev.json').filter((gold) => gold.pilot).map(fromPilot)];

const diskStore: Store = {
  async get(provider, questionId) {
    const path = join(RUNS, provider, `${questionId}.json`);
    return existsSync(path) ? readJson<Recorded>(path) : null;
  },
  async put(record) {
    mkdirSync(join(RUNS, record.provider), { recursive: true });
    writeFileSync(join(RUNS, record.provider, `${record.questionId}.json`), `${JSON.stringify(record, null, 1)}\n`);
  },
};

const memory = new Map<string, Recorded>();
const memoryStore: Store = {
  async get(provider, questionId) {
    return memory.get(`${provider}/${questionId}`) ?? null;
  },
  async put(record) {
    memory.set(`${record.provider}/${record.questionId}`, record);
  },
};

const mockProvider: Provider = {
  id: 'mock',
  model: 'mock',
  async complete() {
    const text = JSON.stringify({ decision: 'not-covered', answer: 'Não sei.', citations: [], routed_to_human: true });
    return { ok: true, status: 200, text, latencyMs: 0, usage: null, limits: {} };
  },
};

const env = existsSync('.dev.vars') ? Object.fromEntries(readFileSync('.dev.vars', 'utf8').split('\n').flatMap((line) => {
  const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
  return match ? [[match[1], match[2]]] : [];
})) : {};

const providerIds = values.providers ? values.providers.split(',') : existsSync(RUNS) ? readdirSync(RUNS).filter((name) => !name.endsWith('.json')) : [];
if (!values.mock && providerIds.length === 0) {
  console.log('Nothing recorded yet. Pass --providers <ids> --live to call providers, or --mock to check the pipeline.');
  process.exit(1);
}

const grades = existsSync(join(RUNS, 'grades.json')) ? readJson<Record<string, Record<string, Grade>>>(join(RUNS, 'grades.json')) : {};
const runs: ProviderRun[] = [];
const callsPerDay = capFrom(env.LLM_CALLS_PER_DAY);
const providers = values.mock
  ? [mockProvider]
  : providerIds.map((id) => (values.live ? paced(withBudget(openAiCompatible(providerConfig(id, env)), diskLedger, callsPerDay)) : { id, model: id, complete: () => Promise.reject(new Error('replay only')) }));

for (const provider of providers) {
  const results = await run(provider, questions, documents, values.mock ? memoryStore : diskStore, values.live || values.mock);
  const model = results.find((entry) => entry.record)?.record?.model ?? provider.model;
  runs.push({ provider: provider.id, model, results, grades: grades[provider.id] ?? {} });
  const missing = results.filter((entry) => !entry.record?.completion.ok);
  console.log(`${provider.id}: ${results.length - missing.length}/${results.length} recorded${missing.length ? `, missing ${missing.map((entry) => entry.question.id).join(' ')}` : ''}`);
  if (values.live) console.log(`${provider.id}: ${await diskLedger.spent(provider.id, utcDay())}/${callsPerDay} calls spent today`);
}

const report = renderReport(runs);
if (values.mock) console.log(report);
else {
  mkdirSync('eval/reports', { recursive: true });
  writeFileSync('eval/reports/b1.md', report);
  console.log('wrote eval/reports/b1.md');
}
