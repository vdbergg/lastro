import type { SqlDatabase } from './database';

export const SESSION_HOURS = 24;

export interface Session {
  id: string;
  expiresAt: string;
}

export async function startSession(db: SqlDatabase, now: Date): Promise<Session> {
  const session = { id: crypto.randomUUID(), expiresAt: new Date(now.getTime() + SESSION_HOURS * 3_600_000).toISOString() };
  await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now.toISOString()).run();
  await db.prepare('INSERT INTO sessions (id, expires_at) VALUES (?, ?)').bind(session.id, session.expiresAt).run();
  return session;
}

export async function findSession(db: SqlDatabase, id: string, now: Date): Promise<Session | null> {
  return db
    .prepare('SELECT id, expires_at AS expiresAt FROM sessions WHERE id = ? AND expires_at > ?')
    .bind(id, now.toISOString())
    .first<Session>();
}

export async function endSession(db: SqlDatabase, session: Session): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE id = ?').bind(session.id).run();
}
