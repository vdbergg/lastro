import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { overlay, parseDocument, type DocumentVersion } from '../domain/corpus';
import type { CorpusName } from './gold';

function load(dir: string): DocumentVersion[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .map((name) => parseDocument(name, readFileSync(join(dir, name), 'utf8')));
}

export function loadCorpora(root: string): Record<CorpusName, DocumentVersion[]> {
  const official = load(join(root, 'corpus/documents'));
  return {
    official,
    conflict: overlay(official, load(join(root, 'corpus/conflict'))),
    adversarial: overlay(official, load(join(root, 'corpus/adversarial'))),
    'without-taxas': official.filter((doc) => doc.document !== 'taxas'),
  };
}
