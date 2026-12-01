import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDocument } from '../../src/domain/corpus';
import { at } from '../../src/domain/validity';
import { queueOn, stateOn } from '../../src/desk/requests';
import { deskRequests } from '../../src/web/answers/requests';
import { simulatedAnswers } from '../../src/web/answers/simulated';

const corpus = readdirSync('corpus/documents')
  .filter((name) => name.endsWith('.md'))
  .map((name) => parseDocument(name, readFileSync(join('corpus/documents', name), 'utf8')));
const request = (id: string) => deskRequests.find((candidate) => candidate.id === id)!;
const state = (id: string, date: string) => {
  const result = stateOn(corpus, request(id).resolvedBy, date);
  return result.state === 'resolved' ? `resolved ${result.since}` : 'open';
};

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : /\.(ts|astro)$/.test(name) ? [path] : [];
  });
}

describe('desk requests', () => {
  it('resolves a request only from the date a new rule answers it', () => {
    expect(state('L-015', '2026-09-30')).toBe('open');
    expect(state('L-015', '2026-10-01')).toBe('resolved 2026-10-01');
    expect(state('L-016', '2026-12-14')).toBe('open');
    expect(state('L-016', '2026-12-15')).toBe('resolved 2026-12-15');
    expect(state('L-012', '2027-06-01')).toBe('open');
    expect(state('L-015', '2027-02-01')).toBe('resolved 2026-10-01');
  });

  it('queues only the requests asked up to the date, newest first', () => {
    expect(queueOn(deskRequests, '2026-09-15').map((entry) => entry.id)).toEqual(['L-015']);
    expect(queueOn(deskRequests, '2026-11-30').map((entry) => entry.id)).toEqual(['L-016', 'L-012', 'L-013', 'L-014', 'L-015']);
  });

  it('cites items that exist on the date the request was asked, and resolves with items that exist later', () => {
    for (const entry of deskRequests) {
      for (const ref of entry.closest) expect(at(corpus, entry.asked)(ref), `${entry.id} ${ref.document} ${ref.item}`).not.toBeNull();
      if (entry.resolvedBy) expect(at(corpus, entry.asked)(entry.resolvedBy), entry.id).toBeNull();
    }
  });

  it('has a case file for every request number shown on a card', () => {
    const shown = simulatedAnswers.flatMap((answer) => Object.values(answer.versions)).flatMap((entry) => (entry.kind === 'gap' ? [entry.request] : []));
    for (const id of new Set(shown)) expect(deskRequests.map((entry) => entry.id)).toContain(id);
  });
});

describe('analyst notes are never a source', () => {
  it('are read and written only by their storage module and the case file page', () => {
    const readers = [...sources('src'), ...sources('scripts')].filter((path) => /\bdrafts?\b/i.test(readFileSync(path, 'utf8')));
    expect(readers.sort()).toEqual(['src/storage/drafts.ts', 'src/web/pages/desk/requests/[id].astro']);
  });

  it('stay out of the corpus the answers are built from', () => {
    expect(readFileSync('src/web/corpus.ts', 'utf8')).toMatch(/corpus\/documents\/\*\.md/);
    expect(readFileSync('src/web/corpus.ts', 'utf8')).not.toMatch(/storage|drafts|session/);
  });
});
