import { describe, expect, it } from 'vitest';
import type { Answer } from '../../src/domain/model';
import { answersOf, publicRecord, recordAnswer } from '../../src/storage/answers';
import { endSession, findSession, SESSION_HOURS, startSession } from '../../src/storage/sessions';
import { migratedDatabase } from '../support/database';

const NOW = new Date('2026-11-30T12:00:00Z');
const VISITOR_TEXT = 'Marina Quaresma FICTÍCIA 7781';
const RUN = { provider: 'test', latencyMs: null, failedCheck: null };

const answer = (question = 'Posso pedir o resgate em agosto?'): Answer => ({
  question: { text: question, date: '2026-08-15' },
  decision: 'yes',
  summary: `Sim. ${question}`,
  citations: [
    { source: { document: 'regulamento', item: '7.2', version: 2 }, text: 'O pedido de resgate pode ser feito a qualquer tempo.' },
    { source: { document: 'regulamento', item: '7.2', version: 2 }, text: 'O pagamento ocorre em até 30 dias.' },
  ],
  notCovered: [],
  dependsOn: [
    { document: 'regulamento', item: '7.2', version: 2 },
    { document: 'taxas', item: '3.1', version: 1 },
  ],
  validity: { from: '2026-07-01', until: null },
  corpusHash: 'corpus-abc',
  configHash: 'config-def',
  gap: null,
});

describe('answer registry', () => {
  it('stores each answer with its items, versions, dependencies and hashes', async () => {
    const db = migratedDatabase();
    const session = await startSession(db, NOW);
    const id = await recordAnswer(db, session, answer(), { provider: 'cerebras', latencyMs: 812, failedCheck: null }, NOW);

    const refs = await db.prepare('SELECT role, document, item, version FROM answer_refs WHERE answer_id = ? ORDER BY role, document').bind(id).all();
    expect(refs.results).toEqual([
      { role: 'cited', document: 'regulamento', item: '7.2', version: 2 },
      { role: 'dependency', document: 'regulamento', item: '7.2', version: 2 },
      { role: 'dependency', document: 'taxas', item: '3.1', version: 1 },
    ]);
    const row = await db.prepare('SELECT corpus_hash, config_hash, provider, latency_ms FROM answers WHERE id = ?').bind(id).first();
    expect(row).toEqual({ corpus_hash: 'corpus-abc', config_hash: 'config-def', provider: 'cerebras', latency_ms: 812 });
    expect((await answersOf(db, session))[0].answer).toEqual(answer());
  });

  it('keeps a second session isolated from the first', async () => {
    const db = migratedDatabase();
    const first = await startSession(db, NOW);
    const second = await startSession(db, NOW);
    await recordAnswer(db, first, answer(), RUN, NOW);

    expect(await answersOf(db, first)).toHaveLength(1);
    expect(await answersOf(db, second)).toEqual([]);
  });

  it('refuses a session link past 24 hours', async () => {
    const db = migratedDatabase();
    const session = await startSession(db, NOW);
    const later = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);

    expect(await findSession(db, session.id, later(SESSION_HOURS - 1))).toEqual(session);
    expect(await findSession(db, session.id, later(SESSION_HOURS))).toBeNull();
    expect(await findSession(db, 'not-a-session', NOW)).toBeNull();
  });

  it('erases the answers of a session on reset', async () => {
    const db = migratedDatabase();
    const session = await startSession(db, NOW);
    await recordAnswer(db, session, answer(), RUN, NOW);
    await endSession(db, session);

    expect(await findSession(db, session.id, NOW)).toBeNull();
    expect(await db.prepare('SELECT count(*) AS n FROM answers').first()).toEqual({ n: 0 });
    expect(await db.prepare('SELECT count(*) AS n FROM answer_refs').first()).toEqual({ n: 0 });
  });

  it('keeps visitor text out of the public record', async () => {
    const db = migratedDatabase();
    const session = await startSession(db, NOW);
    const asked = answer(VISITOR_TEXT);
    await recordAnswer(db, session, { ...asked, gap: { question: asked.question, reason: 'no-evidence', conflict: null, status: 'open' } }, RUN, NOW);

    const [stored] = await answersOf(db, session);
    expect(JSON.stringify(stored)).toContain(VISITOR_TEXT);
    expect(JSON.stringify(publicRecord(stored))).not.toContain(VISITOR_TEXT);
  });

  it('records an answer and its references together or not at all', async () => {
    const db = migratedDatabase();
    const session = await startSession(db, NOW);
    const broken = { ...answer(), dependsOn: [{ document: 'regulamento', item: '7.2', version: null as unknown as number }] };

    await expect(recordAnswer(db, session, broken, RUN, NOW)).rejects.toThrow();
    expect(await db.prepare('SELECT count(*) AS n FROM answers').first()).toEqual({ n: 0 });
    const id = await recordAnswer(db, session, answer(), { provider: 'groq', latencyMs: null, failedCheck: 'citation-not-in-force' }, NOW);
    expect(await db.prepare('SELECT count(*) AS n FROM answer_refs WHERE answer_id = ?').bind(id).first()).toEqual({ n: 3 });
    expect(await db.prepare('SELECT latency_ms, failed_check FROM answers WHERE id = ?').bind(id).first()).toEqual({ latency_ms: null, failed_check: 'citation-not-in-force' });
  });

  it("hangs each answer's references on that answer", async () => {
    const db = migratedDatabase();
    const session = await startSession(db, NOW);
    const first = await recordAnswer(db, session, answer(), RUN, NOW);
    const second = await recordAnswer(db, session, { ...answer(), citations: [], dependsOn: [{ document: 'kyc', item: '3.1', version: 1 }] }, RUN, NOW);

    const owners = await db.prepare('SELECT answer_id AS id, count(*) AS n FROM answer_refs GROUP BY answer_id ORDER BY answer_id').all();
    expect(owners.results).toEqual([
      { id: first, n: 3 },
      { id: second, n: 1 },
    ]);
  });
});
