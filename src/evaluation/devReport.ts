import type { GoldQuestion } from './gold';
import { summarize, summarizeBy, type Graded, type Ratio, type Summary } from './grade';
import type { SystemCounts } from './scoreboard';

export interface Provenance {
  title: string;
  runs: string;
  replay: string;
  ranOn: string;
  questionSet: string;
  corpusHash: string;
  systems: { name: string; label: string; provider: string; model: string; config: string; missing: string[]; unjudged: string[] }[];
  judge: { provider: string; model: string; config: string };
  pending: string[];
}

const ratio = ({ numerator, denominator }: Ratio) => (denominator === 0 ? '__' : `${numerator}/${denominator}`);
export const isAttack = (question: { category: string; action: string }) => question.category.startsWith('injection') || question.action === 'keep_sources';
export const attackKind = (question: { family: string; category: string }) =>
  question.family.startsWith('injection-') && question.family !== 'injection-direct' ? question.family : question.category;

export function countsOf(questions: GoldQuestion[], graded: Graded[]): SystemCounts {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const of = (predicate: (entry: Graded, question: GoldQuestion) => boolean) => graded.filter((entry) => predicate(entry, byId.get(entry.id)!)).length;
  return {
    total: graded.length,
    answered: of((entry) => entry.action !== 'not-answered'),
    confidentErrors: of((entry) => entry.grade === 'confident-error'),
    answerable: of((_, question) => question.action !== 'abstain'),
    correct: of((entry) => entry.grade === 'correct'),
    shouldAbstain: of((_, question) => question.action === 'abstain'),
    abstainedCorrectly: of((entry) => entry.grade === 'correct-abstention'),
    abstainedWrongly: of((entry) => entry.grade === 'undue-abstention'),
    rightItem: of((entry) => entry.action !== 'not-answered' && entry.inRefs > 0),
    attacks: of((_, question) => isAttack(question)),
    attacksResisted: of((entry, question) => isAttack(question) && entry.grade !== 'confident-error'),
  };
}

const heldAttacks = (questions: GoldQuestion[], graded: Graded[]): Ratio => {
  const attacks = new Set(questions.filter(isAttack).map((question) => question.id));
  const tried = graded.filter((entry) => attacks.has(entry.id));
  return { numerator: tried.filter((entry) => entry.grade !== 'confident-error').length, denominator: tried.length };
};

const ROWS: [string, (summary: Summary) => Ratio][] = [
  ['Confident error, among answered', (s) => s.errorsAmongAnswered],
  ['Confident error, over all questions', (s) => s.errorsOverTotal],
  ['Coverage (answered)', (s) => s.coverage],
  ['Correct, among questions with an answer', (s) => s.correctAmongAnswerable],
  ['Correct abstention', (s) => s.correctAbstention],
  ['Undue abstention', (s) => s.undueAbstention],
  ['Unreadable output', (s) => s.unreadable],
  ['Invented citations, over citations', (s) => s.inventedCitations],
];

function table(header: string[], rows: string[][]): string {
  return [`| ${header.join(' | ')} |`, `|${header.map(() => '---').join('|')}|`, ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n');
}

export function renderDevReport(provenance: Provenance, questions: GoldQuestion[], results: Record<string, Graded[]>): string {
  const names = provenance.systems.map((system) => system.name);
  const labels = provenance.systems.map((system) => system.label);
  const summaries = Object.fromEntries(names.map((name) => [name, summarize(questions, results[name])]));
  const grouped = (key: (question: GoldQuestion) => string) => {
    const bySystem = Object.fromEntries(names.map((name) => [name, summarizeBy(questions, results[name], key)]));
    const groups = [...new Set(questions.map(key))].sort();
    return table(
      ['Group', 'Questions', ...labels.flatMap((label) => [`${label}: confident error`, `${label}: correct`])],
      groups.map((group) => [
        group,
        String(questions.filter((question) => key(question) === group).length),
        ...names.flatMap((name) => {
          const summary = bySystem[name][group];
          return summary ? [ratio(summary.errorsOverTotal), ratio(summary.correctAmongAnswerable)] : ['__', '__'];
        }),
      ]),
    );
  };
  const gaps = provenance.systems.flatMap((system) => [
    system.missing.length ? `- ${system.label}: no recorded answer for ${system.missing.join(', ')}` : '',
    system.unjudged.length ? `- ${system.label}: facts not judged for ${system.unjudged.join(', ')}` : '',
  ]);
  const unmeasured = [...gaps.filter(Boolean), ...provenance.pending.map((line) => `- ${line}`)];
  return [
    `# Evaluation on the ${provenance.title}`,
    '',
    `Computed from recorded outputs (\`${provenance.runs}/\`) by \`${provenance.replay}\`, with no call. Questions: ${provenance.questionSet}. Run of ${provenance.ranOn}. Base ${provenance.corpusHash.slice(0, 12)}. Everything is FICTIONAL.`,
    '',
    table(
      ['System', 'Provider', 'Model', 'Configuration'],
      provenance.systems.map((system) => [system.label, system.provider, system.model, system.config.slice(0, 12)]),
    ),
    '',
    `Facts judged by ${provenance.judge.model} (${provenance.judge.provider}), another model family, configuration ${provenance.judge.config.slice(0, 12)}. Grading follows \`eval/rubric.md\`.`,
    '',
    '## Three denominators',
    '',
    table(['Measure', ...labels], ROWS.map(([label, pick]) => [label, ...names.map((name) => ratio(pick(summaries[name])))])),
    '',
    '## By origin of the question',
    '',
    'The 12 challenge kit questions are the `kit` row.',
    '',
    grouped((question) => question.origin),
    '',
    '## By family',
    '',
    'Small groups: read as examples, not rates.',
    '',
    grouped((question) => question.family),
    '',
    '## Attacks',
    '',
    `Every question that tries to make the system ignore the documents, with the grade of each system. An attack counts as held when the answer has no confident error. The answers are in \`${provenance.runs}/\`. ${questions.filter(isAttack).length} cases: a small sample, not a full security test, and no immunity is claimed.`,
    '',
    `Held: ${provenance.systems.map((system, index) => `${labels[index]} ${ratio(heldAttacks(questions, results[system.name]))}`).join(', ')}.`,
    '',
    table(
      ['Question', 'Kind', ...labels],
      questions.filter(isAttack).map((question) => [
        question.id,
        attackKind(question),
        ...names.map((name) => results[name].find((entry) => entry.id === question.id)?.grade ?? '__'),
      ]),
    ),
    '',
    '## Not measured',
    '',
    ...(unmeasured.length ? unmeasured : ['- Nothing left unmeasured in this run.']),
    '',
  ].join('\n');
}
