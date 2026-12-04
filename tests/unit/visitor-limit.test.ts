import { describe, expect, it } from 'vitest';
import { answerQuestion, limited } from '../../src/answering/answer';
import { loadCorpora } from '../../src/evaluation/corpora';
import { withBudget } from '../../src/llm/budget';
import { chain } from '../../src/llm/chain';
import { simulated } from '../../src/llm/simulated';
import { storedLedger } from '../../src/storage/calls';
import { addressKey, admit, gate, networkOf, nextHour } from '../../src/storage/quota';
import { aiOff, askOnce, askProvider, held, questionsPerHour } from '../../src/web/live';
import { migratedDatabase } from '../support/database';

const official = loadCorpora('.').official;
const now = new Date('2026-12-02T14:20:00Z');
const question = { text: 'Posso pedir o resgate com 20 dias?', date: '2026-10-28' };
const answer = JSON.stringify({ decision: 'no', summary: 'Só depois de 30 dias.', citations: ['regulamento/7.2/1'], not_covered: [] });
const down = (status: number) => simulated(() => ({ ok: false, status, text: 'down' }));

describe('provider chain', () => {
  it('moves to the next provider when one times out, is rate limited, refuses its key or fails', async () => {
    for (const status of [0, 401, 429, 503]) {
      const first = down(status);
      const second = simulated(() => answer);
      const outcome = await answerQuestion(chain([first, second]), official, question, 'pt-BR');
      expect(outcome.kind).toBe('card');
      expect([first.calls.length, second.calls.length]).toEqual([1, 1]);
    }
  });

  it('does not move on when the request itself is refused', async () => {
    const first = down(400);
    const second = simulated(() => answer);
    expect((await answerQuestion(chain([first, second]), official, question, 'pt-BR')).kind).toBe('failed');
    expect(second.calls).toHaveLength(0);
  });

  it('reports the daily cap only when every provider has spent it', async () => {
    const db = migratedDatabase();
    const ledger = storedLedger(db);
    const today = () => '2026-12-02';
    const spent = chain([withBudget(simulated(() => answer), ledger, 0, today), withBudget({ ...simulated(() => answer), id: 'other' }, ledger, 0, today)]);
    expect(limited(await answerQuestion(spent, official, question, 'pt-BR'))).toBe(true);
    const halfDown = chain([withBudget(simulated(() => answer), ledger, 0, today), down(503)]);
    const outcome = await answerQuestion(halfDown, official, question, 'pt-BR');
    expect(outcome).toMatchObject({ kind: 'failed', reason: 'provider status 503' });
    expect(limited(outcome)).toBe(false);
    const capAndRateLimit = chain([withBudget(simulated(() => answer), ledger, 0, today), down(429)]);
    expect(limited(await answerQuestion(capAndRateLimit, official, question, 'pt-BR'))).toBe(false);
  });

  it('shares the daily cap across requests through the database', async () => {
    const db = migratedDatabase();
    const model = simulated(() => answer);
    const perRequest = () => chain([withBudget(model, storedLedger(db), 2, () => '2026-12-02')]);
    const outcomes = [];
    for (const text of ['Primeira?', 'Segunda?', 'Terceira?']) outcomes.push((await askOnce(db, perRequest(), official, 'hash', { ...question, text }, 'pt-BR', now)).outcome);
    expect(outcomes.map(limited)).toEqual([false, false, true]);
    expect(model.calls).toHaveLength(2);
  });
});

describe('questions per visitor', () => {
  it('holds a visitor past the hourly limit and lets them back the next hour', async () => {
    const db = migratedDatabase();
    const visitor = [{ key: 'visitor:a', perHour: 2 }];
    const results = [];
    for (let asked = 0; asked < 3; asked += 1) results.push(await admit(db, visitor, now));
    expect(results).toEqual([true, true, false]);
    expect(await admit(db, visitor, nextHour(now))).toBe(true);
    expect(nextHour(now).toISOString()).toBe('2026-12-02T15:00:00.000Z');
  });

  it('keeps the address backstop when the visitor cookie is cleared', async () => {
    const db = migratedDatabase();
    const address = await addressKey(db, '203.0.113.7', now);
    const asks = [];
    for (const visitor of ['visitor:a', 'visitor:b', 'visitor:c']) asks.push(await admit(db, [{ key: address, perHour: 2 }, { key: visitor, perHour: 10 }], now));
    expect(asks).toEqual([true, true, false]);
  });

  it('does not spend the address when the visitor is the one held', async () => {
    const db = migratedDatabase();
    const address = await addressKey(db, '203.0.113.7', now);
    expect(await admit(db, [{ key: address, perHour: 2 }, { key: 'visitor:a', perHour: 0 }], now)).toBe(false);
    expect(await admit(db, [{ key: address, perHour: 2 }, { key: 'visitor:b', perHour: 1 }], now)).toBe(true);
    expect(await admit(db, [{ key: address, perHour: 2 }, { key: 'visitor:c', perHour: 1 }], now)).toBe(true);
  });

  it('never stores the address, and the same address keys alike within a day', async () => {
    const db = migratedDatabase();
    const key = await addressKey(db, '203.0.113.7', now);
    expect(key).not.toContain('203.0.113.7');
    expect(await addressKey(db, '203.0.113.7', now)).toBe(key);
    expect(await addressKey(db, '203.0.113.8', now)).not.toBe(key);
  });

  it('counts an IPv6 address by its /64 network, so rotating inside it gives no new allowance', async () => {
    expect(networkOf('2001:db8:0:12:aaaa::1')).toBe('2001:db8:0:12::/64');
    expect(networkOf('2001:0DB8:0000:0012:ffff:1:2:3')).toBe('2001:db8:0:12::/64');
    expect(networkOf('2001:db8::')).toBe('2001:db8:0:0::/64');
    expect(networkOf('::1')).toBe('0:0:0:0::/64');
    expect(networkOf('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(networkOf('::FFFF:198.51.100.9')).toBe('198.51.100.9');
    const db = migratedDatabase();
    const key = await addressKey(db, '2001:db8:0:12:aaaa::1', now);
    expect(await addressKey(db, '2001:db8:0:12:bbbb::9', now)).toBe(key);
    expect(await addressKey(db, '2001:db8:0:13::1', now)).not.toBe(key);
  });

  it('answers a repeated question from the cache without a call, even past the limit', async () => {
    const db = migratedDatabase();
    const model = simulated(() => answer);
    const quota = gate(db, async () => [{ key: 'visitor:a', perHour: 1 }], now);
    const first = await askOnce(db, model, official, 'hash', question, 'pt-BR', now, quota);
    const again = await askOnce(db, model, official, 'hash', { ...question, text: 'posso pedir o resgate com 20 dias' }, 'pt-BR', now, quota);
    const other = await askOnce(db, model, official, 'hash', { ...question, text: 'Outra pergunta?' }, 'pt-BR', now, quota);
    expect(first.outcome.kind).toBe('card');
    expect(again.outcome).toEqual(first.outcome);
    expect(held(other.outcome)).toBe(true);
    expect(model.calls).toHaveLength(1);
  });
});

describe('questions that get no answer', () => {
  it('give the allowance back when the providers fail or no call was needed', async () => {
    const db = migratedDatabase();
    const quota = gate(db, async () => [{ key: 'visitor:a', perHour: 1 }], now);
    expect(held((await askOnce(db, down(503), official, 'hash', question, 'pt-BR', now, quota)).outcome)).toBe(false);
    const noRule = await askOnce(db, simulated(() => answer), official, 'hash', { text: 'Pergunta sem regra?', date: '1990-01-01' }, 'pt-BR', now, quota);
    expect(noRule.outcome).toMatchObject({ kind: 'gap', attempts: 0 });
    expect((await askOnce(db, simulated(() => answer), official, 'hash', question, 'pt-BR', now, quota)).outcome.kind).toBe('card');
    expect(held((await askOnce(db, simulated(() => answer), official, 'hash', { ...question, text: 'Mais uma?' }, 'pt-BR', now, quota)).outcome)).toBe(true);
  });

  it('drops the counts of past hours', async () => {
    const db = migratedDatabase();
    await admit(db, [{ key: 'visitor:a', perHour: 5 }], now);
    await admit(db, [{ key: 'visitor:b', perHour: 5 }], nextHour(now));
    expect(await db.prepare('SELECT key FROM ask_quota').all<{ key: string }>()).toEqual({ results: [{ key: 'visitor:b' }] });
  });
});

describe('free questions switch', () => {
  it('is off when told so or without a provider, and chains the providers named', () => {
    const db = migratedDatabase();
    const keys = { CEREBRAS_API_KEY: 'k', GROQ_API_KEY: 'k' };
    expect(aiOff({ ...keys, ASK_PROVIDER: 'cerebras,groq', AI_OFF: '1' })).toBe(true);
    expect(askProvider({ ...keys, ASK_PROVIDER: 'cerebras,groq', AI_OFF: 'true' }, db)).toBeNull();
    expect(askProvider({ ...keys, ASK_PROVIDER: '' }, db)).toBeNull();
    expect(askProvider({ ...keys, ASK_PROVIDER: 'cerebras, groq' }, db)?.id).toBe('cerebras>groq');
    expect(askProvider({ CEREBRAS_API_KEY: 'k', ASK_PROVIDER: 'cerebras,groq' }, db)?.id).toBe('cerebras');
  });

  it('reads the hourly limits from the environment', () => {
    expect(questionsPerHour(undefined, 10)).toBe(10);
    expect(questionsPerHour(' 3 ', 10)).toBe(3);
    expect(questionsPerHour('ten', 10)).toBe(10);
    expect(questionsPerHour('', 10)).toBe(10);
    expect(questionsPerHour('0', 10)).toBe(0);
  });
});
