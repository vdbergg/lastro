import type { SqlDatabase } from './database';

export async function schemaVersion(db: SqlDatabase): Promise<string | null> {
  const row = await db.prepare('SELECT value FROM schema_info WHERE key = ?').bind('version').first<{ value: string }>();
  return row?.value ?? null;
}
