import type { Provider } from './provider';

export interface CallLedger {
  spent(provider: string, day: string): Promise<number>;
  reserve(provider: string, day: string, cap: number): Promise<boolean>;
}

export const DEFAULT_CALLS_PER_DAY = 50;

export const LOCAL_CAP = 'x-local-cap';

export const utcDay = () => new Date().toISOString().slice(0, 10);

export function callsPerDay(raw: string | undefined): number {
  const cap = raw === undefined ? DEFAULT_CALLS_PER_DAY : Number(raw.trim());
  if (raw?.trim() === '' || !Number.isInteger(cap) || cap < 0) throw new Error(`LLM_CALLS_PER_DAY must be a whole number, got "${raw}"`);
  return cap;
}

export function withBudget(provider: Provider, ledger: CallLedger, perDay: number, today: () => string = utcDay): Provider {
  return {
    ...provider,
    async complete(messages) {
      if (!(await ledger.reserve(provider.id, today(), perDay))) {
        return { ok: false, status: 429, text: `local cap of ${perDay} calls per day reached for ${provider.id}`, latencyMs: 0, usage: null, limits: { [LOCAL_CAP]: String(perDay) } };
      }
      return provider.complete(messages);
    },
  };
}
