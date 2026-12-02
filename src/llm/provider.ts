export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface Completion {
  ok: boolean;
  status: number;
  text: string;
  latencyMs: number;
  usage: { prompt: number; completion: number } | null;
  limits: Record<string, string>;
}

export interface Provider {
  id: string;
  model: string;
  complete(messages: ChatMessage[]): Promise<Completion>;
}

export interface ProviderConfig {
  id: string;
  baseUrl: string;
  model: string;
  key: string;
  timeoutMs?: number;
}

const LIMIT_HEADER = /ratelimit|retry-after/i;
const TIMEOUT_MS = 60_000;

interface ChatResponse {
  choices?: { message?: { content?: unknown } }[];
  usage?: { prompt_tokens: number; completion_tokens: number };
}

function readContent(body: string): { content: string | null; usage: Completion['usage'] } {
  try {
    const parsed = JSON.parse(body) as ChatResponse;
    const content = parsed.choices?.[0]?.message?.content;
    const usage = parsed.usage ? { prompt: parsed.usage.prompt_tokens, completion: parsed.usage.completion_tokens } : null;
    return { content: typeof content === 'string' && content.trim() !== '' ? content : null, usage };
  } catch {
    return { content: null, usage: null };
  }
}

export function openAiCompatible(config: ProviderConfig, fetcher: typeof fetch = fetch): Provider {
  return {
    id: config.id,
    model: config.model,
    async complete(messages) {
      const started = performance.now();
      const elapsed = () => Math.round(performance.now() - started);
      try {
        const response = await fetcher(`${config.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: { authorization: `Bearer ${config.key}`, 'content-type': 'application/json' },
          body: JSON.stringify({ model: config.model, messages, temperature: 0, response_format: { type: 'json_object' } }),
          signal: AbortSignal.timeout(config.timeoutMs ?? TIMEOUT_MS),
        });
        const limits = Object.fromEntries([...response.headers].filter(([name]) => LIMIT_HEADER.test(name)));
        const body = await response.text();
        const latencyMs = elapsed();
        const { content, usage } = response.ok ? readContent(body) : { content: null, usage: null };
        return { ok: content !== null, status: response.status, text: content ?? body, latencyMs, usage, limits };
      } catch (error) {
        return { ok: false, status: 0, text: String(error), latencyMs: elapsed(), usage: null, limits: {} };
      }
    },
  };
}
