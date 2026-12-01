import { describe, expect, it } from 'vitest';
import { withBudget, type CallLedger } from '../../src/llm/budget';
import { paced } from '../../src/llm/pace';
import type { Completion, Provider } from '../../src/llm/provider';

const scripted = (replies: Partial<Completion>[]) => {
  const calls: number[] = [];
  let clock = 0;
  const provider: Provider = {
    id: 'p',
    model: 'm',
    async complete() {
      calls.push(clock);
      const reply = replies.shift() ?? {};
      return { ok: (reply.status ?? 200) === 200, status: 200, text: '{}', latencyMs: 1, usage: null, limits: {}, ...reply };
    },
  };
  const waited: number[] = [];
  const wrapped = paced(
    provider,
    async (ms) => {
      waited.push(ms);
      clock += ms;
    },
    () => clock,
  );
  return { provider, wrapped, calls, waited };
};

describe('pacing', () => {
  it('spaces calls by the per-minute request limit the provider reports', async () => {
    const perMinute = { limits: { 'x-ratelimit-limit-requests-minute': '5' } };
    const { wrapped, calls } = scripted([perMinute, perMinute, perMinute]);
    for (let call = 0; call < 3; call += 1) await wrapped.complete([]);
    expect(calls).toEqual([0, 12_000, 24_000]);
  });

  it('does not wait when the provider reports no per-minute limit', async () => {
    const { wrapped, waited } = scripted([{}, {}]);
    await wrapped.complete([]);
    await wrapped.complete([]);
    expect(waited).toEqual([]);
  });

  it('retries once after the retry-after the provider asks for', async () => {
    const { wrapped, calls } = scripted([{ status: 429, limits: { 'retry-after': '90' } }, { status: 429, limits: { 'retry-after': '90' } }]);
    const completion = await wrapped.complete([]);
    expect(calls).toEqual([0, 90_000]);
    expect(completion.status).toBe(429);
  });

  it('waits a full minute when the provider asks for less or says nothing', async () => {
    const { wrapped, calls } = scripted([{ status: 429, limits: { 'retry-after': '2' } }, {}, { status: 429 }, {}]);
    await wrapped.complete([]);
    expect((await wrapped.complete([])).status).toBe(200);
    expect(calls).toEqual([0, 60_000, 60_000, 120_000]);
  });

  it('gives up at once when the provider asks to wait too long', async () => {
    const { wrapped, calls } = scripted([{ status: 429, limits: { 'retry-after': '3600' } }]);
    expect((await wrapped.complete([])).status).toBe(429);
    expect(calls).toEqual([0]);
  });

  it('retries up to a pause of two minutes and not beyond', async () => {
    const at = (seconds: string) => scripted([{ status: 429, limits: { 'retry-after': seconds } }, {}]);
    const allowed = at('120');
    await allowed.wrapped.complete([]);
    expect(allowed.calls).toEqual([0, 120_000]);
    const refused = at('121');
    await refused.wrapped.complete([]);
    expect(refused.calls).toEqual([0]);
  });

  it('does not retry a retry-after it cannot read, or a failure that is not a 429', async () => {
    for (const reply of [{ status: 429, limits: { 'retry-after': 'Wed, 02 Dec 2026 10:00:00 GMT' } }, { status: 500 }, { status: 0 }]) {
      const { wrapped, calls } = scripted([reply, {}]);
      await wrapped.complete([]);
      expect(calls).toEqual([0]);
    }
  });

  it('counts the retry against the daily cap and never retries the cap itself', async () => {
    let spent = 0;
    const ledger: CallLedger = {
      spent: async () => spent,
      reserve: async (_provider, _day, cap) => (spent < cap ? ((spent += 1), true) : false),
    };
    const { provider: raw, calls } = scripted([{ status: 429 }, {}, { status: 429 }]);
    const waited: number[] = [];
    const capped = paced(withBudget(raw, ledger, 2, () => '2026-12-01'), async (ms) => void waited.push(ms), () => 0);
    expect((await capped.complete([])).status).toBe(200);
    expect(spent).toBe(2);
    const refused = await capped.complete([]);
    expect(refused.status).toBe(429);
    expect(calls).toHaveLength(2);
    expect(waited).toEqual([60_000]);
  });
});
