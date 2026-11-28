import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openSqlite } from '../../src/storage/sqlite';
import { schemaVersion } from '../../src/storage/schema';

describe('storage', () => {
  it('applies the migrations to a local SQLite database', async () => {
    const db = openSqlite();
    db.exec(readFileSync('migrations/0001_init.sql', 'utf8'));
    expect(await schemaVersion(db)).toBe('1');
  });
});
