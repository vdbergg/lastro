import type { SqlDatabase } from './database';
import type { Session } from './sessions';

export const DRAFT_MAX_LENGTH = 2000;

export async function saveDraft(db: SqlDatabase, session: Session, request: string, text: string, now: Date): Promise<void> {
  await db
    .prepare(
      `INSERT INTO drafts (session_id, request, text, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (session_id, request) DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at`,
    )
    .bind(session.id, request, text.slice(0, DRAFT_MAX_LENGTH), now.toISOString())
    .run();
}

export async function draftFor(db: SqlDatabase, session: Session, request: string): Promise<string | null> {
  const row = await db.prepare('SELECT text FROM drafts WHERE session_id = ? AND request = ?').bind(session.id, request).first<{ text: string }>();
  return row?.text ?? null;
}
