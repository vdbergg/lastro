import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { CallLedger } from '../src/llm/budget';

const PATH = '.llm-calls.json';

type Counts = Record<string, Record<string, number>>;

const read = (): Counts => (existsSync(PATH) ? (JSON.parse(readFileSync(PATH, 'utf8')) as Counts) : {});

export const diskLedger: CallLedger = {
  async spent(provider, day) {
    return read()[day]?.[provider] ?? 0;
  },
  async reserve(provider, day, cap) {
    const counts = read();
    const spent = counts[day]?.[provider] ?? 0;
    if (spent >= cap) return false;
    counts[day] = { ...counts[day], [provider]: spent + 1 };
    writeFileSync(`${PATH}.tmp`, `${JSON.stringify(counts, null, 1)}\n`);
    renameSync(`${PATH}.tmp`, PATH);
    return true;
  },
};
