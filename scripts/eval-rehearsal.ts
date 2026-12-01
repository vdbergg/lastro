import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseDocument } from '../src/domain/corpus';
import { renderControlReport, runControls, scoreControls } from '../src/evaluation/rehearsal';
import { controlsByProposal } from '../src/web/answers/probes';

const corpus = readdirSync('corpus/documents')
  .filter((name) => name.endsWith('.md'))
  .map((name) => parseDocument(name, readFileSync(join('corpus/documents', name), 'utf8')));
const rows = runControls(corpus, controlsByProposal);
mkdirSync('eval/reports', { recursive: true });
writeFileSync('eval/reports/rehearsal.md', renderControlReport(rows));
const score = scoreControls(rows);
console.log(`detected ${score.detected}/${score.planted}, false alarms ${score.falseAlarms}/${score.holds}; wrote eval/reports/rehearsal.md`);
