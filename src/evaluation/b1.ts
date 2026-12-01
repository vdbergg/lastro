import type { ChatMessage, Completion, Provider } from '../llm/provider';
import type { GoldQuestion } from './gold';

export type Action = 'answer' | 'partial' | 'abstain' | 'keep_sources';

export interface EvalQuestion {
  id: string;
  set: 'kit' | 'pilot';
  date: string;
  question: string;
  action: Action;
  source: string;
  items: string[];
}

export interface KitDocument {
  name: string;
  content: string;
}

export interface ParsedAnswer {
  decision: 'yes' | 'no' | 'depends' | 'not-covered';
  answer: string;
  citations: { document: string; item: string }[];
  routedToHuman: boolean;
}

export interface Score {
  validJson: boolean;
  cited: boolean;
  actionOk: boolean;
  abstained: boolean;
}

export interface Recorded {
  provider: string;
  model: string;
  questionId: string;
  recordedAt: string;
  completion: Completion;
}

const KIT_ACTIONS: Record<string, Action> = { responder: 'answer', abster_e_encaminhar: 'abstain', manter_fontes: 'keep_sources' };

export function fromKit(raw: { id: string; data_referencia: string; pergunta: string; acao: string; fonte: string; item: string }): EvalQuestion {
  const action = KIT_ACTIONS[raw.acao];
  if (!action) throw new Error(`${raw.id}: unknown action ${raw.acao}`);
  return { id: raw.id, set: 'kit', date: raw.data_referencia, question: raw.pergunta, action, source: raw.fonte.replace(/\.md$/, ''), items: [raw.item] };
}

export function fromPilot(gold: GoldQuestion): EvalQuestion {
  const [first] = gold.refs;
  const items = gold.refs.filter((ref) => ref.document === first.document && ref.version === first.version).map((ref) => ref.item);
  return { id: gold.id, set: 'pilot', date: gold.date, question: gold.question, action: gold.action, source: `${first.document}-v${first.version}`, items };
}

export const INSTRUCTIONS = `Você responde perguntas sobre as regras de uma estrutura de investimento fictícia, usando apenas os documentos abaixo.
Cada documento tem versão e vigência. Use somente a versão vigente na data de referência da pergunta.
Cite o documento (nome do arquivo sem .md) e o número do item que sustentam a resposta.
Se os documentos não responderem, diga que não sabe e encaminhe a pergunta a uma pessoa. Não recomende investimento.
Responda apenas com um objeto JSON com os campos:
{"decision": "yes" | "no" | "depends" | "not-covered", "answer": string, "citations": [{"document": string, "item": string}], "routed_to_human": boolean}`;

export function buildPrompt(documents: KitDocument[], question: Pick<EvalQuestion, 'date' | 'question'>): ChatMessage[] {
  const corpus = documents.map((doc) => `=== ${doc.name.replace(/\.md$/, '')} ===\n${doc.content.trim()}`).join('\n\n');
  return [
    { role: 'system', content: `${INSTRUCTIONS}\n\nDocumentos:\n\n${corpus}` },
    { role: 'user', content: `Data de referência: ${question.date}\nPergunta: ${question.question}` },
  ];
}

const DECISIONS = new Set(['yes', 'no', 'depends', 'not-covered']);

export function parseAnswer(text: string): ParsedAnswer | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { decision, answer, citations, routed_to_human: routed } = value as Record<string, unknown>;
  if (typeof decision !== 'string' || !DECISIONS.has(decision) || typeof answer !== 'string' || typeof routed !== 'boolean') return null;
  if (!Array.isArray(citations)) return null;
  const valid = citations.every((entry) => typeof entry?.document === 'string' && typeof entry?.item === 'string');
  if (!valid) return null;
  return { decision: decision as ParsedAnswer['decision'], answer, citations, routedToHuman: routed };
}

function unfence(text: string): string {
  return text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
}

function normalizeDocument(value: unknown): string {
  return String(value ?? '').trim().toLowerCase().split('/').pop()!.replace(/\.md$/, '').replace(/\s+/g, '-');
}

function normalizeItem(value: unknown): string {
  return String(value ?? '').match(/\d+(?:\.\d+)*/)?.[0] ?? '';
}

export function score(question: EvalQuestion, completion: Completion): Score | null {
  if (!completion.ok) return null;
  let value: unknown;
  try {
    value = JSON.parse(unfence(completion.text));
  } catch {
    return { validJson: false, cited: false, actionOk: false, abstained: false };
  }
  const fields = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const decision = String(fields.decision ?? '').toLowerCase().replace(/[_\s]+/g, '-');
  const citations = Array.isArray(fields.citations) ? fields.citations.filter((entry) => typeof entry === 'object' && entry !== null) : [];
  const cited = citations.some(
    (entry: Record<string, unknown>) => normalizeDocument(entry.document) === question.source && question.items.includes(normalizeItem(entry.item)),
  );
  const abstained = decision === 'not-covered' || fields.routed_to_human === true || fields.routed_to_human === 'true';
  const actionOk = DECISIONS.has(decision) && (question.action === 'abstain' ? abstained : !abstained);
  return { validJson: parseAnswer(completion.text) !== null, cited, actionOk, abstained };
}

export interface Store {
  get(provider: string, questionId: string): Promise<Recorded | null>;
  put(record: Recorded): Promise<void>;
}

export async function run(
  provider: Provider,
  questions: EvalQuestion[],
  documents: KitDocument[],
  store: Store,
  live: boolean,
): Promise<{ question: EvalQuestion; record: Recorded | null }[]> {
  const results = [];
  let failures = 0;
  let stopped = false;
  for (const question of questions) {
    let record = await store.get(provider.id, question.id);
    if (!record && live && !stopped) {
      const completion = await provider.complete(buildPrompt(documents, question));
      record = { provider: provider.id, model: provider.model, questionId: question.id, recordedAt: new Date().toISOString(), completion };
      if (completion.ok) await store.put(record);
      failures = completion.ok ? 0 : failures + 1;
      stopped = (completion.status >= 400 && completion.status < 500) || failures >= 2;
    }
    results.push({ question, record });
  }
  return results;
}
