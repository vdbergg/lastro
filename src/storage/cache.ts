import type { SqlDatabase } from './database';

export async function cached<T>(db: SqlDatabase, key: string): Promise<T | null> {
  const row = await db.prepare('SELECT outcome FROM answer_cache WHERE key = ?').bind(key).first<{ outcome: string }>();
  return row ? (JSON.parse(row.outcome) as T) : null;
}

export async function keep(db: SqlDatabase, key: string, value: unknown, now: Date): Promise<void> {
  await db.prepare('INSERT OR REPLACE INTO answer_cache (key, outcome, created_at) VALUES (?, ?, ?)').bind(key, JSON.stringify(value), now.toISOString()).run();
}
