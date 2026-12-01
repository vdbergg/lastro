import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openSqlite } from '../../src/storage/sqlite';

export function migratedDatabase() {
  const db = openSqlite();
  for (const name of readdirSync('migrations').filter((file) => file.endsWith('.sql')).sort()) db.exec(readFileSync(join('migrations', name), 'utf8'));
  return db;
}
