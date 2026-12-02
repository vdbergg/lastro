import type { DocumentVersion } from '../domain/corpus';
import type { Question } from '../domain/model';
import { answerQuestion, type Outcome } from '../answering/answer';
import { instructions, type Language } from '../answering/prompt';
import { callsPerDay, withBudget } from '../llm/budget';
import { providerConfig, providerIds } from '../llm/catalog';
import { chain } from '../llm/chain';
import { openAiCompatible, type Provider } from '../llm/provider';
import { cached, keep } from '../storage/cache';
import { storedLedger } from '../storage/calls';
import type { SqlDatabase } from '../storage/database';
import { open, type Gate } from '../storage/quota';

export type Vars = Record<string, string | undefined>;

const LIVE_TIMEOUT_MS = 12_000;

export const HELD = 'visitor limit';

export const held = (outcome: Outcome): boolean => outcome.kind === 'failed' && outcome.reason === HELD;

export const aiOff = (vars: Vars): boolean => ['1', 'true'].includes(vars.AI_OFF?.trim().toLowerCase() ?? '') || !vars.ASK_PROVIDER?.trim();

export function askProvider(vars: Vars, db: SqlDatabase): Provider | null {
  if (aiOff(vars)) return null;
  const providers = vars
    .ASK_PROVIDER!.split(',')
    .map((id) => id.trim())
    .flatMap((id) => {
      if (!providerIds.includes(id)) {
        console.warn(`free questions: unknown provider ${id}`);
        return [];
      }
      try {
        return [withBudget(openAiCompatible({ ...providerConfig(id, vars), timeoutMs: LIVE_TIMEOUT_MS }), storedLedger(db), callsPerDay(vars.ASK_CALLS_PER_DAY))];
      } catch (error) {
        console.warn(`free questions: ${id} off, ${error instanceof Error ? error.message : String(error)}`);
        return [];
      }
    });
  return providers.length > 0 ? chain(providers) : null;
}

export function questionsPerHour(raw: string | undefined, fallback: number): number {
  const limit = Number(raw?.trim() || Number.NaN);
  if (Number.isInteger(limit) && limit >= 0) return limit;
  if (raw !== undefined) console.warn(`questions per hour must be a whole number, got "${raw}"; using ${fallback}`);
  return fallback;
}

export const questionKey = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s?!.]+$/u, '');

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export interface Asked {
  key: string;
  outcome: Outcome;
}

export async function askOnce(
  db: SqlDatabase,
  provider: Provider,
  corpus: DocumentVersion[],
  corpusHash: string,
  question: Question,
  language: Language,
  now: Date,
  quota: Gate = open,
): Promise<Asked> {
  const key = await sha256(JSON.stringify([questionKey(question.text), question.date, language, corpusHash, provider.id, provider.model, instructions(language)]));
  const hit = await cached<Outcome>(db, key);
  if (hit) return { key, outcome: hit };
  if (!(await quota.take())) return { key, outcome: { kind: 'failed', reason: HELD, attempts: 0 } };
  const outcome = await answerQuestion(provider, corpus, question, language);
  if (outcome.kind === 'failed' || outcome.attempts === 0) await quota.giveBack();
  if (outcome.kind !== 'failed') await keep(db, key, outcome, now);
  return { key, outcome };
}

export const recalled = (db: SqlDatabase, key: string): Promise<Outcome | null> => (/^[0-9a-f]{64}$/.test(key) ? cached<Outcome>(db, key) : Promise.resolve(null));
