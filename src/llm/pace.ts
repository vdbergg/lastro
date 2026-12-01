import { LOCAL_CAP } from './budget';
import type { Completion, Provider } from './provider';

const WINDOW_MS = 60_000;
const MAX_WAIT_MS = 120_000;

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function retryPause({ status, limits }: Completion): number | null {
  if (status !== 429 || LOCAL_CAP in limits) return null;
  const asked = Number(limits['retry-after'] ?? 0) * 1000;
  if (!Number.isFinite(asked)) return null;
  const pause = Math.max(asked, WINDOW_MS);
  return pause <= MAX_WAIT_MS ? pause : null;
}

export function paced(provider: Provider, wait: (ms: number) => Promise<void> = sleep, now: () => number = Date.now): Provider {
  let next = 0;
  const call: Provider['complete'] = async (messages) => {
    if (next > now()) await wait(next - now());
    const completion = await provider.complete(messages);
    const perMinute = Number(completion.limits['x-ratelimit-limit-requests-minute']);
    next = perMinute > 0 ? now() + Math.ceil(WINDOW_MS / perMinute) : 0;
    return completion;
  };
  return {
    ...provider,
    async complete(messages) {
      const completion = await call(messages);
      const pause = retryPause(completion);
      if (pause === null) return completion;
      await wait(pause);
      return call(messages);
    },
  };
}
