import type { CallLedger } from '../llm/budget';
import type { SqlDatabase } from './database';

export function storedLedger(db: SqlDatabase): CallLedger {
  return {
    async spent(provider, day) {
      const row = await db.prepare('SELECT calls FROM model_calls WHERE day = ? AND provider = ?').bind(day, provider).first<{ calls: number }>();
      return row?.calls ?? 0;
    },
    async reserve(provider, day, cap) {
      if (cap <= 0) return false;
      const row = await db
        .prepare(
          `INSERT INTO model_calls (day, provider, calls) VALUES (?, ?, 1)
           ON CONFLICT (day, provider) DO UPDATE SET calls = calls + 1 WHERE calls < ?
           RETURNING calls`,
        )
        .bind(day, provider, cap)
        .first<{ calls: number }>();
      return row !== null;
    },
  };
}
