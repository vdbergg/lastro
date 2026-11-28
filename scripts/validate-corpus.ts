import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { CorpusParseError, overlay, parseDocument, type DocumentVersion } from '../src/domain/corpus';
import { validateCorpus } from '../src/domain/validate';

function load(dir: string): DocumentVersion[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .map((name) => read(join(dir, name)));
}

function read(path: string): DocumentVersion {
  try {
    return parseDocument(path, readFileSync(path, 'utf8'));
  } catch (error) {
    if (!(error instanceof CorpusParseError)) throw error;
    console.log(error.message);
    process.exit(1);
  }
}

const official = load('corpus/documents');
const sets = {
  official,
  adversarial: overlay(official, load('corpus/adversarial')),
  conflict: overlay(official, load('corpus/conflict')),
};

let failed = false;
for (const [name, docs] of Object.entries(sets)) {
  const problems = validateCorpus(docs);
  const items = docs.reduce((total, doc) => total + doc.items.length, 0);
  console.log(`${name}: ${docs.length} document versions, ${items} items, ${problems.length} problems`);
  for (const problem of problems) console.log(`  ${problem}`);
  failed ||= problems.length > 0;
}

const leaked = official.filter((doc) => doc.testCopy);
for (const doc of leaked) console.log(`  ${doc.source}: test copy inside the official base`);
failed ||= leaked.length > 0;

const testCopies = [...load('corpus/adversarial'), ...load('corpus/conflict')];
const officialByName = new Map(official.map((doc) => [basename(doc.source), doc]));
for (const copy of testCopies) {
  const original = officialByName.get(basename(copy.source));
  if (original && (original.document !== copy.document || original.version !== copy.version)) {
    console.log(`  ${copy.source}: does not replace ${original.document}@${original.version}`);
    failed = true;
  }
}
const unlabeled = testCopies.filter((doc) => !doc.testCopy);
for (const doc of unlabeled) console.log(`  ${doc.source}: test copy without test_copy label`);
failed ||= unlabeled.length > 0;

process.exit(failed ? 1 : 0);
