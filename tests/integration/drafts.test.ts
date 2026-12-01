import { describe, expect, it } from 'vitest';
import { DRAFT_MAX_LENGTH, draftFor, saveDraft } from '../../src/storage/drafts';
import { endSession, startSession } from '../../src/storage/sessions';
import { migratedDatabase } from '../support/database';

const NOW = new Date('2026-11-30T12:00:00Z');

describe('analyst notes', () => {
  it('keep one draft per session and request, replaced on save', async () => {
    const db = migratedDatabase();
    const session = await startSession(db, NOW);
    await saveDraft(db, session, 'L-014', 'primeira', NOW);
    await saveDraft(db, session, 'L-014', 'segunda', NOW);
    expect(await draftFor(db, session, 'L-014')).toBe('segunda');
    expect(await draftFor(db, session, 'L-015')).toBeNull();
  });

  it('are invisible to another session and erased with the session', async () => {
    const db = migratedDatabase();
    const mine = await startSession(db, NOW);
    const other = await startSession(db, NOW);
    await saveDraft(db, mine, 'L-014', 'só minha', NOW);
    expect(await draftFor(db, other, 'L-014')).toBeNull();
    await endSession(db, mine);
    expect(await db.prepare('SELECT count(*) AS n FROM drafts').first()).toEqual({ n: 0 });
  });

  it('are cut at the maximum length', async () => {
    const db = migratedDatabase();
    const session = await startSession(db, NOW);
    await saveDraft(db, session, 'L-014', 'x'.repeat(DRAFT_MAX_LENGTH + 50), NOW);
    expect((await draftFor(db, session, 'L-014'))?.length).toBe(DRAFT_MAX_LENGTH);
  });
});
