import { LOCAL_CAP } from './budget';
import type { Completion, Provider } from './provider';

const UNAVAILABLE = 503;

const passesOn = ({ status }: Completion) => status !== 400;
const capped = (completion: Completion) => LOCAL_CAP in completion.limits;

export function chain(providers: Provider[]): Provider {
  return {
    id: providers.map((provider) => provider.id).join('>'),
    model: providers[0].model,
    async complete(messages) {
      const failures: Completion[] = [];
      for (const provider of providers) {
        const completion = await provider.complete(messages);
        if (completion.ok || !passesOn(completion)) return completion;
        failures.push(completion);
      }
      const last = failures.at(-1)!;
      return failures.every(capped) ? last : { ...last, status: UNAVAILABLE, limits: {} };
    },
  };
}
