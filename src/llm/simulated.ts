import type { ChatMessage, Completion, Provider } from './provider';

export type Reply = string | Partial<Completion>;

export function simulated(replies: Reply[] | ((messages: ChatMessage[]) => Reply)): Provider & { calls: ChatMessage[][] } {
  const queue = Array.isArray(replies) ? [...replies] : null;
  const calls: ChatMessage[][] = [];
  return {
    id: 'simulated',
    model: 'simulated',
    calls,
    async complete(messages) {
      calls.push(messages);
      const reply = queue ? queue.shift() : (replies as (messages: ChatMessage[]) => Reply)(messages);
      if (reply === undefined) throw new Error('simulated provider has no reply left');
      const base: Completion = { ok: true, status: 200, text: '', latencyMs: 0, usage: null, limits: {} };
      return typeof reply === 'string' ? { ...base, text: reply } : { ...base, ...reply };
    },
  };
}
