import { describe, expect, it } from 'vitest';
import type { Answer } from '../../src/domain/model';
import { answersOf, recordAnswer } from '../../src/storage/answers';
import { cached, keep } from '../../src/storage/cache';
import { draftFor, saveDraft } from '../../src/storage/drafts';
import { admit } from '../../src/storage/quota';
import { findSession, startSession } from '../../src/storage/sessions';
import { migratedDatabase } from '../support/database';

const NOW = new Date('2026-12-04T12:00:00Z');
const PAYLOADS = [
  "'; DROP TABLE sessions; --",
  "' OR '1'='1",
  "x' UNION SELECT id, expires_at FROM sessions --",
  '"); DELETE FROM drafts; --',
  "1; UPDATE ask_quota SET asked = 0 WHERE '1'='1",
];

const tables = async (db: ReturnType<typeof migratedDatabase>) =>
  (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all<{ name: string }>()).results.map((row) => row.name);

const answer = (question: string): Answer => ({
  question: { text: question, date: '2026-08-15' },
  decision: 'yes',
  summary: 'Sim.',
  citations: [{ source: { document: 'regulamento', item: '7.2', version: 2 }, text: 'O pedido de resgate pode ser feito a qualquer tempo.' }],
  notCovered: [],
  dependsOn: [{ document: 'regulamento', item: '7.2', version: 2 }],
  validity: { from: '2026-07-01', until: null },
  corpusHash: 'corpus-abc',
  configHash: 'config-def',
  gap: null,
});

describe('SQL injection through every stored text', () => {
  it('stores attack text as plain text and leaves every table in place', async () => {
    const db = migratedDatabase();
    const before = await tables(db);
    const session = await startSession(db, NOW);
    for (const [index, payload] of PAYLOADS.entries()) {
      await saveDraft(db, session, `L-01${index}`, payload, NOW);
      await recordAnswer(db, session, answer(payload), { provider: 'test', latencyMs: null, failedCheck: null }, NOW);
      await keep(db, `key-${index}`, { question: payload }, NOW);
    }
    for (const [index, payload] of PAYLOADS.entries()) {
      expect(await draftFor(db, session, `L-01${index}`)).toBe(payload);
      expect(await cached(db, `key-${index}`)).toEqual({ question: payload });
    }
    expect((await answersOf(db, session)).map((stored) => stored.answer.question.text)).toEqual(PAYLOADS);
    expect(await tables(db)).toEqual(before);
    expect(await findSession(db, session.id, NOW)).toEqual(session);
  });

  it('finds nothing when the lookup value is an attack', async () => {
    const db = migratedDatabase();
    const session = await startSession(db, NOW);
    await saveDraft(db, session, 'L-014', 'anotação', NOW);
    await keep(db, 'real-key', { question: 'pergunta' }, NOW);
    for (const payload of PAYLOADS) {
      expect(await findSession(db, payload, NOW)).toBeNull();
      expect(await draftFor(db, session, payload)).toBeNull();
      expect(await cached(db, payload)).toBeNull();
    }
  });

  it('keeps an attack used as a limit key from touching other keys', async () => {
    const db = migratedDatabase();
    expect(await admit(db, [{ key: 'visitor:a', perHour: 1 }], NOW)).toBe(true);
    for (const payload of PAYLOADS) expect(await admit(db, [{ key: payload, perHour: 1 }], NOW)).toBe(true);
    expect(await admit(db, [{ key: 'visitor:a', perHour: 1 }], NOW)).toBe(false);
  });
});
