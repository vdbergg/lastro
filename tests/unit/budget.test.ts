import { describe, expect, it } from 'vitest';
import { run, type Store } from '../../src/evaluation/b1';
import { callsPerDay, withBudget, type CallLedger } from '../../src/llm/budget';
import type { Provider } from '../../src/llm/provider';

const memoryLedger = (): CallLedger => {
  const counts = new Map<string, number>();
  return {
    async spent(provider, day) {
      return counts.get(`${day}/${provider}`) ?? 0;
    },
    async reserve(provider, day, cap) {
      const spent = counts.get(`${day}/${provider}`) ?? 0;
      if (spent >= cap) return false;
      counts.set(`${day}/${provider}`, spent + 1);
      return true;
    },
  };
};

const counting = (id: string, status = 200): Provider & { calls: number } => {
  const provider = {
    id,
    model: 'm',
    calls: 0,
    async complete() {
      provider.calls += 1;
      return { ok: status === 200, status, text: '{}', latencyMs: 1, usage: null, limits: {} };
    },
  };
  return provider;
};

describe('call budget', () => {
  it('never reaches the provider past the daily cap', async () => {
    const inner = counting('cerebras');
    const capped = withBudget(inner, memoryLedger(), 2, () => '2026-11-30');
    const statuses = [];
    for (let call = 0; call < 4; call += 1) statuses.push((await capped.complete([])).status);
    expect(statuses).toEqual([200, 200, 429, 429]);
    expect(inner.calls).toBe(2);
  });

  it('counts failed calls too', async () => {
    const inner = counting('groq', 503);
    const capped = withBudget(inner, memoryLedger(), 1, () => '2026-11-30');
    await capped.complete([]);
    expect((await capped.complete([])).status).toBe(429);
    expect(inner.calls).toBe(1);
  });

  it('keeps one cap per provider and per day', async () => {
    const ledger = memoryLedger();
    let day = '2026-11-30';
    const first = withBudget(counting('cerebras'), ledger, 1, () => day);
    const second = withBudget(counting('gemini'), ledger, 1, () => day);
    expect((await first.complete([])).ok).toBe(true);
    expect((await second.complete([])).ok).toBe(true);
    expect((await first.complete([])).ok).toBe(false);
    day = '2026-12-01';
    expect((await first.complete([])).ok).toBe(true);
  });

  it('stops an evaluation run at the cap', async () => {
    const inner = counting('cerebras');
    const store: Store = { get: async () => null, put: async () => {} };
    const questions = ['q1', 'q2', 'q3', 'q4'].map((id) => ({ id, set: 'kit' as const, date: '2026-08-15', question: id, action: 'answer' as const, source: 'regulamento-v1', items: ['1'] }));
    const results = await run(withBudget(inner, memoryLedger(), 2, () => '2026-11-30'), questions, [], store, true);
    expect(inner.calls).toBe(2);
    expect(results.filter((entry) => entry.record?.completion.ok)).toHaveLength(2);
    expect(results.filter((entry) => entry.record === null)).toHaveLength(1);
  });

  it('refuses a cap that is not a whole number, so the cap never turns off', () => {
    expect(callsPerDay(undefined)).toBe(50);
    expect(callsPerDay('0')).toBe(0);
    expect(callsPerDay(' 80 ')).toBe(80);
    for (const raw of ['', 'fifty', '-1', '2.5']) expect(() => callsPerDay(raw)).toThrow(/whole number/);
  });
});
