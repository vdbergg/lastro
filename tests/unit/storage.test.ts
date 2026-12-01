import { describe, expect, it } from 'vitest';
import { schemaVersion } from '../../src/storage/schema';
import { migratedDatabase } from '../support/database';

describe('storage', () => {
  it('applies the migrations to a local SQLite database', async () => {
    expect(await schemaVersion(migratedDatabase())).toBe('3');
  });
});
