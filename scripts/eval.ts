import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { instructions } from '../src/answering/prompt';
import { corpusHash } from '../src/domain/corpus';
import { INSTRUCTIONS as PLAIN_INSTRUCTIONS, type KitDocument } from '../src/evaluation/b1';
import { loadCorpora } from '../src/evaluation/corpora';
import { countsOf, renderDevReport } from '../src/evaluation/devReport';
import { CORPORA, type CorpusName, type GoldQuestion } from '../src/evaluation/gold';
import { JUDGE_INSTRUCTIONS } from '../src/evaluation/judge';
import { gradeSystem, runJudge, runLastro, runPlain, type AnswerRecord, type JudgeRecord, type RunStore, type SystemName } from '../src/evaluation/run';
import { gradesOf, variationOf, type RunVariation, type Scoreboard } from '../src/evaluation/scoreboard';
import { documentsFor, type SourceFile } from '../src/evaluation/systems';
import { callsPerDay, withBudget } from '../src/llm/budget';
import { modelFor, providerConfig } from '../src/llm/catalog';
import { paced } from '../src/llm/pace';
import { openAiCompatible } from '../src/llm/provider';
import { diskLedger } from './call-ledger';

const { values } = parseArgs({
  options: {
    live: { type: 'boolean', default: false },
    set: { type: 'string', default: 'dev' },
    subset: { type: 'string', default: 'full' },
    lastro: { type: 'string', default: 'cerebras' },
    plain: { type: 'string', default: 'groq' },
    judge: { type: 'string', default: 'gemini' },
  },
});

const SETS = {
  dev: { gold: 'eval/gold/dev.json', title: 'development set', scoreboard: 'scoreboard.json' },
  reserved: {
    gold: 'eval/reserved/reserved.json',
    title: 'reserved set',
    scoreboard: 'scoreboard-reserved.json',
    pending: ['Blind human check of a sample, pre-registered in `eval/rubric.md` ("Conferência humana"): not done in this delivery.'],
  },
  repeat: { gold: 'eval/gold/dev.json', title: 'development set, second run', scoreboard: 'scoreboard-repeat.json', repeats: 'dev' },
} as const;
if (!Object.hasOwn(SETS, values.set!)) throw new Error(`--set must be one of ${Object.keys(SETS).join(', ')}`);
const setName = values.set as keyof typeof SETS;
const SET = SETS[setName];
if (setName !== 'dev' && values.subset === 'daily') throw new Error('--subset daily applies only to the development set');
const RUNS = `eval/runs/${setName}`;
const DAILY = 30;
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const sha = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

const storeAt = (runs: string): RunStore => ({
  async answer(system, id) {
    const path = join(runs, system, `${id}.json`);
    return existsSync(path) ? readJson<AnswerRecord>(path) : null;
  },
  async keepAnswer(record) {
    mkdirSync(join(runs, record.system), { recursive: true });
    writeFileSync(join(runs, record.system, `${record.questionId}.json`), `${JSON.stringify(record, null, 1)}\n`);
  },
  async judged(system, id) {
    const path = join(runs, `judge-${system}`, `${id}.json`);
    return existsSync(path) ? readJson<JudgeRecord>(path) : null;
  },
  async keepJudged(record) {
    mkdirSync(join(runs, `judge-${record.system}`), { recursive: true });
    writeFileSync(join(runs, `judge-${record.system}`, `${record.questionId}.json`), `${JSON.stringify(record, null, 1)}\n`);
  },
});
const store = storeAt(RUNS);

const files = (dir: string): SourceFile[] =>
  readdirSync(dir)
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .sort()
    .map((name) => ({ name, content: readFileSync(join(dir, name), 'utf8') }));
const sources = { documents: files('corpus/documents'), conflict: files('corpus/conflict'), adversarial: files('corpus/adversarial') };
const corpora = loadCorpora('.');
const documents = Object.fromEntries(CORPORA.map((name) => [name, documentsFor(name, sources)])) as Record<CorpusName, KitDocument[]>;
const baseHash = await corpusHash([...sources.documents, ...sources.conflict.map((file) => ({ ...file, name: `conflict/${file.name}` })), ...sources.adversarial.map((file) => ({ ...file, name: `adversarial/${file.name}` }))]);

const gold = readJson<GoldQuestion[]>(SET.gold);
const daily = new Set(gold.map((question) => question.id).toSorted((a, b) => sha(a).localeCompare(sha(b))).slice(0, DAILY));
const questions = values.subset === 'daily' ? gold.filter((question) => daily.has(question.id)) : gold;

const env = existsSync('.dev.vars')
  ? Object.fromEntries(
      readFileSync('.dev.vars', 'utf8')
        .split('\n')
        .flatMap((line) => {
          const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
          return match ? [[match[1], match[2]]] : [];
        }),
    )
  : {};
const live = (id: string) => paced(withBudget(openAiCompatible(providerConfig(id, env)), diskLedger, callsPerDay(env.LLM_CALLS_PER_DAY)));
const modelOf = (id: string) => modelFor(id, env);

const source = (...paths: string[]) =>
  paths.flatMap((path) => (path.endsWith('/') ? readdirSync(path).sort().map((name) => join(path, name)) : [path])).map((path) => [path, readFileSync(path, 'utf8')]);
const messages = readJson<Record<string, string>>('src/web/i18n/pt-BR.json');
const shownToJudge = Object.entries(messages).filter(([key]) => ['gap.title', 'live.next', 'live.missing', 'card.not_said'].includes(key) || key.startsWith('live.reason.'));

const configs = {
  lastro: sha([values.lastro, modelOf(values.lastro!), instructions('pt-BR'), baseHash, source('src/answering/', 'src/evaluation/systems.ts'), shownToJudge]),
  b1: sha([values.plain, modelOf(values.plain!), PLAIN_INSTRUCTIONS, baseHash, source('src/evaluation/b1.ts')]),
  judge: sha([values.judge, modelOf(values.judge!), JUDGE_INSTRUCTIONS, source('src/evaluation/judge.ts')]),
};

if (values.live) {
  const report = (label: string, progress: { called: number; reused: number; stoppedAt: string | null }) =>
    console.log(`${label}: ${progress.called} called, ${progress.reused} reused${progress.stoppedAt ? `, stopped at ${progress.stoppedAt} (call cap or provider limit)` : ''}`);
  report('lastro', await runLastro(live(values.lastro!), configs.lastro, corpora, questions, store));
  report('b1', await runPlain(live(values.plain!), configs.b1, documents, questions, store));
  const judge = live(values.judge!);
  for (const system of ['lastro', 'b1'] as SystemName[]) report(`judge ${system}`, await runJudge(judge, configs.judge, configs[system], system, questions, store));
}

const systems = [
  { name: 'lastro' as const, label: 'Lastro', provider: values.lastro!, config: configs.lastro },
  { name: 'b1' as const, label: 'Plain chatbot', provider: values.plain!, config: configs.b1 },
];
const graded = Object.fromEntries(
  await Promise.all(systems.map(async (system) => [system.name, await gradeSystem(system.name, system.config, configs.judge, questions, corpora, store)] as const)),
);
const recordedOn = systems.flatMap((system) => questions.map((question) => existsSync(join(RUNS, system.name, `${question.id}.json`)) ? readJson<AnswerRecord>(join(RUNS, system.name, `${question.id}.json`)).recordedAt.slice(0, 10) : '')).filter(Boolean).sort().at(-1) ?? '__';
const questionSet = values.subset === 'daily' ? `daily subset, ${questions.length} of ${gold.length} development questions` : `${SET.title}, ${questions.length} questions`;
const markdown = renderDevReport(
  {
    title: SET.title,
    runs: RUNS,
    replay: setName === 'dev' ? 'make eval-replay' : `make eval-replay SET=${setName}`,
    ranOn: recordedOn,
    questionSet,
    corpusHash: baseHash,
    systems: systems.map((system) => ({
      ...system,
      provider: graded[system.name].provider ?? system.provider,
      model: graded[system.name].model ?? modelOf(system.provider),
      missing: graded[system.name].missing,
      unjudged: graded[system.name].unjudged,
    })),
    judge: { provider: values.judge!, model: modelOf(values.judge!), config: configs.judge },
    pending: 'pending' in SET ? [...SET.pending] : [],
  },
  questions.filter((question) => !graded.lastro.missing.includes(question.id) && !graded.b1.missing.includes(question.id)),
  {
    lastro: graded.lastro.graded.filter((entry) => !graded.b1.missing.includes(entry.id)),
    b1: graded.b1.graded.filter((entry) => !graded.lastro.missing.includes(entry.id)),
  },
);
mkdirSync('eval/reports', { recursive: true });
const name = values.subset === 'daily' ? 'dev-daily' : setName;
writeFileSync(`eval/reports/${name}.md`, markdown);
console.log(`wrote eval/reports/${name}.md`);
const complete = systems.every((system) => graded[system.name].missing.length === 0 && graded[system.name].unjudged.length === 0);
if (values.subset !== 'daily' && complete) {
  const board: Scoreboard = {
    ranOn: recordedOn,
    questionSet: setName,
    corpusHash: baseHash.slice(0, 12),
    configHash: configs.lastro.slice(0, 12),
    lastro: countsOf(questions, graded.lastro.graded),
    plain: countsOf(questions, graded.b1.graded),
    grades: gradesOf(graded.lastro.graded, graded.b1.graded),
  };
  writeFileSync(`eval/reports/${SET.scoreboard}`, `${JSON.stringify(board, null, 1)}\n`);
  console.log(`wrote eval/reports/${SET.scoreboard}`);
  if ('repeats' in SET) {
    const first = Object.fromEntries(
      await Promise.all(systems.map(async (system) => [system.name, await gradeSystem(system.name, system.config, configs.judge, questions, corpora, storeAt(`eval/runs/${SET.repeats}`))] as const)),
    );
    const variation: RunVariation = {
      ranOn: recordedOn,
      configHash: configs.lastro.slice(0, 12),
      lastro: variationOf(first.lastro.graded, graded.lastro.graded),
      plain: variationOf(first.b1.graded, graded.b1.graded),
    };
    writeFileSync('eval/reports/variation.json', `${JSON.stringify(variation, null, 1)}\n`);
    console.log('wrote eval/reports/variation.json');
  }
}
