import { readFileSync } from 'node:fs';
import { loadCorpora } from '../src/evaluation/corpora';
import { validateReserved, type GoldQuestion } from '../src/evaluation/gold';

const [path] = process.argv.slice(2);
if (!path) {
  console.log('usage: npx tsx scripts/check-reserved.ts <reserved.json>');
  process.exit(2);
}

const reserved = JSON.parse(readFileSync(path, 'utf8')) as GoldQuestion[];
const development = JSON.parse(readFileSync('eval/gold/dev.json', 'utf8')) as GoldQuestion[];
const problems = validateReserved(reserved, loadCorpora('.'), development);
for (const problem of problems) console.log(problem);
if (!Array.isArray(reserved)) process.exit(1);

const count = (key: 'category' | 'corpus' | 'origin') =>
  Object.entries(Object.groupBy(reserved, (question) => question[key])).map(([value, items]) => `${value} ${items!.length}`).join(', ');
console.log(`${reserved.length} questions, ${new Set(reserved.map((question) => question.family)).size} families, ${problems.length} problems`);
console.log(`category: ${count('category')}`);
console.log(`corpus: ${count('corpus')}`);
console.log(`origin: ${count('origin')}`);
process.exit(problems.length > 0 ? 1 : 0);
