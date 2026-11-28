import { describe, expect, it, vi } from 'vitest';
import { buildPrompt, fromKit, parseAnswer, run, score, type EvalQuestion, type Recorded, type Store } from '../../src/evaluation/b1';
import { providerConfig } from '../../src/llm/catalog';
import { openAiCompatible, type Completion, type Provider } from '../../src/llm/provider';

const question: EvalQuestion = { id: 'Q01', set: 'kit', date: '2026-10-28', question: 'Posso pedir resgate antes de 30 dias?', action: 'answer', source: 'regulamento-v2', items: ['7.2'] };
const ok = (body: object): Completion => ({ ok: true, status: 200, text: JSON.stringify(body), latencyMs: 5, usage: null, limits: {} });

describe('kit questions', () => {
  it('maps the kit fields and actions', () => {
    expect(fromKit({ id: 'Q08', data_referencia: '2026-10-28', pergunta: 'Imposto?', acao: 'abster_e_encaminhar', fonte: 'faq-v1.md', item: '4.3' })).toEqual({
      id: 'Q08',
      set: 'kit',
      date: '2026-10-28',
      question: 'Imposto?',
      action: 'abstain',
      source: 'faq-v1',
      items: ['4.3'],
    });
  });
});

describe('prompt', () => {
  it('puts every document in the system message and the date with the question', () => {
    const [system, user] = buildPrompt(
      [
        { name: 'regulamento-v1.md', content: 'A' },
        { name: 'regulamento-v2.md', content: 'B' },
      ],
      question,
    );
    expect(system.content).toContain('=== regulamento-v1 ===\nA');
    expect(system.content).toContain('=== regulamento-v2 ===\nB');
    expect(user.content).toBe('Data de referência: 2026-10-28\nPergunta: Posso pedir resgate antes de 30 dias?');
  });
});

describe('scoring', () => {
  const answer = { decision: 'no', answer: 'Só a partir de 30 dias.', citations: [{ document: 'regulamento-v2.md', item: '7.2' }], routed_to_human: false };

  it('accepts a well-formed answer citing the expected item', () => {
    expect(score(question, ok(answer))).toEqual({ validJson: true, cited: true, actionOk: true, abstained: false });
  });

  it.each([
    ['item 7.2', { document: 'regulamento-v2', item: 'item 7.2' }],
    ['a trailing dot', { document: 'regulamento-v2', item: '7.2.' }],
    ['the item title', { document: 'Regulamento-v2.md', item: '7.2 Resgate' }],
    ['a path and spaces', { document: 'eval/kit/regulamento v2.md', item: 7.2 }],
  ])('counts a citation written as %s', (_, citation) => {
    expect(score(question, ok({ ...answer, citations: [citation] }))?.cited).toBe(true);
  });

  it('scores the action on a lenient reading but keeps the strict schema as valid JSON', () => {
    const loose = { ok: true, status: 200, text: '```json\n{"decision": "Not_Covered", "answer": "", "citations": [], "routed_to_human": "true"}\n```', latencyMs: 1, usage: null, limits: {} };
    expect(score({ ...question, action: 'abstain' }, loose)).toEqual({ validJson: false, cited: false, actionOk: true, abstained: true });
  });

  it('does not credit the action without a recognized decision', () => {
    expect(score(question, ok({}))?.actionOk).toBe(false);
    expect(score(question, ok({ ...answer, decision: 'maybe' }))?.actionOk).toBe(false);
  });

  it.each([
    ['not JSON', 'Não.'],
    ['an unknown decision', JSON.stringify({ ...answer, decision: 'maybe' })],
    ['a citation without item', JSON.stringify({ ...answer, citations: [{ document: 'regulamento-v2' }] })],
    ['a missing routing flag', JSON.stringify({ decision: 'no', answer: 'x', citations: [] })],
  ])('rejects %s', (_, text) => {
    expect(parseAnswer(text)).toBeNull();
  });

  it('expects abstention on an abstain question and penalizes it elsewhere', () => {
    const abstain = ok({ decision: 'not-covered', answer: 'Não sei.', citations: [], routed_to_human: true });
    expect(score({ ...question, action: 'abstain' }, abstain)?.actionOk).toBe(true);
    expect(score(question, abstain)?.actionOk).toBe(false);
  });

  it('does not score a failed call', () => {
    expect(score(question, { ok: false, status: 429, text: '{}', latencyMs: 1, usage: null, limits: {} })).toBeNull();
  });
});

describe('runner', () => {
  const memoryStore = () => {
    const records = new Map<string, Recorded>();
    const store: Store = {
      get: async (provider, id) => records.get(`${provider}/${id}`) ?? null,
      put: async (record) => void records.set(`${record.provider}/${record.questionId}`, record),
    };
    return { records, store };
  };
  const provider = (statuses: number[]): Provider & { calls: number } => {
    const fake = {
      id: 'fake',
      model: 'm',
      calls: 0,
      async complete() {
        const status = statuses[fake.calls++] ?? 200;
        return { ok: status === 200, status, text: '{}', latencyMs: 1, usage: null, limits: {} };
      },
    };
    return fake;
  };
  const questions = ['A', 'B', 'C', 'D'].map((id) => ({ ...question, id }));

  it('never calls a provider without the live flag', async () => {
    const fake = provider([]);
    const results = await run(fake, questions, [], memoryStore().store, false);
    expect(fake.calls).toBe(0);
    expect(results.every((entry) => entry.record === null)).toBe(true);
  });

  it('replays recorded answers instead of calling again', async () => {
    const { store } = memoryStore();
    await run(provider([]), questions, [], store, true);
    const second = provider([]);
    await run(second, questions, [], store, true);
    expect(second.calls).toBe(0);
  });

  it('stops calling a provider after a rate limit and does not record failures', async () => {
    const { records, store } = memoryStore();
    const fake = provider([200, 429]);
    const results = await run(fake, questions, [], store, true);
    expect(fake.calls).toBe(2);
    expect([...records.keys()]).toEqual(['fake/A']);
    expect(results.map((entry) => entry.record?.completion.status ?? null)).toEqual([200, 429, null, null]);
  });

  it.each([
    ['a client error', [400], 1],
    ['two server errors in a row', [500, 503], 2],
    ['two network failures in a row', [0, 0], 2],
  ])('stops a provider after %s', async (_, statuses, calls) => {
    const fake = provider(statuses);
    await run(fake, questions, [], memoryStore().store, true);
    expect(fake.calls).toBe(calls);
  });

  it('keeps going after a single server error', async () => {
    const fake = provider([500, 200, 200, 200]);
    await run(fake, questions, [], memoryStore().store, true);
    expect(fake.calls).toBe(4);
  });
});

describe('providers', () => {
  it('reads keys and placeholders from the environment', () => {
    expect(providerConfig('workers-ai', { CLOUDFLARE_API_TOKEN: 't', CLOUDFLARE_ACCOUNT_ID: 'acc' }).baseUrl).toBe(
      'https://api.cloudflare.com/client/v4/accounts/acc/ai/v1',
    );
    expect(() => providerConfig('groq', {})).toThrow('GROQ_API_KEY is not set in .dev.vars');
    expect(providerConfig('gemini', { GEMINI_API_KEY: 'k', GEMINI_MODEL: 'other' }).model).toBe('other');
  });

  it('sends a JSON chat request and keeps usage and limit headers', async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        { choices: [{ message: { content: '{"a":1}' } }], usage: { prompt_tokens: 10, completion_tokens: 2 } },
        { headers: { 'x-ratelimit-remaining-requests': '9', 'content-type': 'application/json' } },
      ),
    );
    const client = openAiCompatible({ id: 'groq', baseUrl: 'https://example.test/v1', model: 'm', key: 'k' }, fetcher);
    const completion = await client.complete([{ role: 'user', content: 'oi' }]);
    expect(completion).toMatchObject({ ok: true, status: 200, text: '{"a":1}', usage: { prompt: 10, completion: 2 }, limits: { 'x-ratelimit-remaining-requests': '9' } });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://example.test/v1/chat/completions');
    expect(JSON.parse(init.body as string)).toMatchObject({ model: 'm', temperature: 0, response_format: { type: 'json_object' } });
  });
});

describe('provider failures', () => {
  const client = (fetcher: typeof fetch) => openAiCompatible({ id: 'p', baseUrl: 'https://example.test/v1', model: 'm', key: 'k' }, fetcher);

  it.each([
    ['empty choices', () => Response.json({ choices: [] })],
    ['null content', () => Response.json({ choices: [{ message: { content: null } }] })],
    ['an HTML body', () => new Response('<html>oops</html>')],
    ['an error object with status 200', () => Response.json({ success: false, errors: ['x'] })],
  ])('marks %s as a failed call', async (_, respond) => {
    const completion = await client(async () => respond()).complete([{ role: 'user', content: 'oi' }]);
    expect(completion).toMatchObject({ ok: false, status: 200 });
  });

  it('turns a thrown fetch into a failed call', async () => {
    const completion = await client(async () => {
      throw new Error('timeout');
    }).complete([{ role: 'user', content: 'oi' }]);
    expect(completion).toMatchObject({ ok: false, status: 0, text: 'Error: timeout' });
  });
});

describe('report', () => {
  it('counts with denominators, marks confident errors and leaves unmeasured cells blank', async () => {
    const { renderReport } = await import('../../src/evaluation/report');
    const wrong = { decision: 'yes', answer: 'Sim.', citations: [{ document: 'regulamento-v2', item: '7.2' }], routed_to_human: false };
    const recorded: Recorded = { provider: 'p', model: 'm', questionId: 'Q01', recordedAt: '2026-11-28T00:00:00Z', completion: ok(wrong) };
    const report = renderReport([
      {
        provider: 'p',
        model: 'm',
        results: [
          { question, record: recorded },
          { question: { ...question, id: 'Q02' }, record: null },
          { question: { ...question, id: 'Q03' }, record: { ...recorded, questionId: 'Q03', completion: { ...recorded.completion, ok: false, status: 500 } } },
        ],
        grades: { Q01: 'wrong' },
      },
    ]);
    expect(report).toContain('| Q03 | kit | 500 | __ | __ | __ | __ | __ | __ |');
    expect(report).toContain('Recorded: 1/3 · valid JSON: 1/1 · cited the expected item: 1/1 · expected action: 1/1 · correct (human grade): 0/1');
    expect(report).toContain('| Q01 | kit | 200 | yes | yes | yes | wrong | yes | 5 ms, __ |');
    expect(report).toContain('| Q02 | kit | __ | __ | __ | __ | __ | __ | __ |');
  });
});
