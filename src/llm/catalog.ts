import type { ProviderConfig } from './provider';

interface Entry {
  baseUrl: string;
  model: string;
  keyVar: string;
}

const CATALOG: Record<string, Entry> = {
  cerebras: { baseUrl: 'https://api.cerebras.ai/v1', model: 'gpt-oss-120b', keyVar: 'CEREBRAS_API_KEY' },
  groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b', keyVar: 'GROQ_API_KEY' },
  sambanova: { baseUrl: 'https://api.sambanova.ai/v1', model: 'gpt-oss-120b', keyVar: 'SAMBANOVA_API_KEY' },
  'workers-ai': {
    baseUrl: 'https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/ai/v1',
    model: '@cf/openai/gpt-oss-120b',
    keyVar: 'CLOUDFLARE_API_TOKEN',
  },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-flash-lite-latest', keyVar: 'GEMINI_API_KEY' },
};

export const providerIds = Object.keys(CATALOG);

const modelVar = (id: string) => `${id.toUpperCase().replace('-', '_')}_MODEL`;

export function modelFor(id: string, env: Record<string, string | undefined>): string {
  const entry = CATALOG[id];
  if (!entry) throw new Error(`unknown provider ${id}; known: ${providerIds.join(', ')}`);
  return env[modelVar(id)] ?? entry.model;
}

export function providerConfig(id: string, env: Record<string, string | undefined>): ProviderConfig {
  const entry = CATALOG[id];
  if (!entry) throw new Error(`unknown provider ${id}; known: ${providerIds.join(', ')}`);
  const key = env[entry.keyVar];
  if (!key) throw new Error(`${entry.keyVar} is not set in .dev.vars`);
  const baseUrl = entry.baseUrl.replace(/\$\{(\w+)\}/g, (_, name: string) => {
    const value = env[name];
    if (!value) throw new Error(`${name} is not set in .dev.vars`);
    return value;
  });
  return { id, baseUrl, model: modelFor(id, env), key };
}
