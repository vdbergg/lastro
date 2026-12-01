import type { DocumentVersion } from '../domain/corpus';
import type { Question } from '../domain/model';
import { answerQuestion, type Outcome } from '../answering/answer';
import { instructions, type Language } from '../answering/prompt';
import { callsPerDay, withBudget } from '../llm/budget';
import { providerConfig, providerIds } from '../llm/catalog';
import { openAiCompatible, type Provider } from '../llm/provider';
import { cached, keep } from '../storage/cache';
import { storedLedger } from '../storage/calls';
import type { SqlDatabase } from '../storage/database';

export type Vars = Record<string, string | undefined>;

export function askProvider(vars: Vars, db: SqlDatabase): Provider | null {
  const id = vars.ASK_PROVIDER?.trim();
  if (!id || !providerIds.includes(id)) return null;
  try {
    return withBudget(openAiCompatible(providerConfig(id, vars)), storedLedger(db), callsPerDay(vars.ASK_CALLS_PER_DAY));
  } catch (error) {
    console.warn(`free questions off: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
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
): Promise<Asked> {
  const key = await sha256(JSON.stringify([questionKey(question.text), question.date, language, corpusHash, provider.id, provider.model, instructions(language)]));
  const hit = await cached<Outcome>(db, key);
  if (hit) return { key, outcome: hit };
  const outcome = await answerQuestion(provider, corpus, question, language);
  if (outcome.kind !== 'failed') await keep(db, key, outcome, now);
  return { key, outcome };
}

export const recalled = (db: SqlDatabase, key: string): Promise<Outcome | null> => (/^[0-9a-f]{64}$/.test(key) ? cached<Outcome>(db, key) : Promise.resolve(null));
