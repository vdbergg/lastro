import type { SqlDatabase } from './database';

export interface Allowance {
  key: string;
  perHour: number;
}

export const hourOf = (now: Date) => now.toISOString().slice(0, 13);

export function nextHour(now: Date): Date {
  const next = new Date(now);
  next.setUTCMinutes(60, 0, 0);
  return next;
}

async function take(db: SqlDatabase, { key, perHour }: Allowance, hour: string): Promise<boolean> {
  if (perHour <= 0) return false;
  const row = await db
    .prepare(
      `INSERT INTO ask_quota (key, hour, asked) VALUES (?, ?, 1)
       ON CONFLICT (key, hour) DO UPDATE SET asked = asked + 1 WHERE asked < ?
       RETURNING asked`,
    )
    .bind(key, hour, perHour)
    .first<{ asked: number }>();
  return row !== null;
}

const giveBack = (db: SqlDatabase, key: string, hour: string) => db.prepare('UPDATE ask_quota SET asked = asked - 1 WHERE key = ? AND hour = ?').bind(key, hour).run();

export interface Gate {
  take(): Promise<boolean>;
  giveBack(): Promise<void>;
}

export const open: Gate = { take: async () => true, giveBack: async () => {} };

export const gate = (db: SqlDatabase, allowances: () => Promise<Allowance[]>, now: Date): Gate => ({
  take: async () => admit(db, await allowances(), now),
  giveBack: async () => {
    for (const { key } of await allowances()) await giveBack(db, key, hourOf(now));
  },
});

export async function admit(db: SqlDatabase, allowances: Allowance[], now: Date): Promise<boolean> {
  const hour = hourOf(now);
  await db.prepare('DELETE FROM ask_quota WHERE hour < ?').bind(hour).run();
  const taken: string[] = [];
  for (const allowance of allowances) {
    if (!(await take(db, allowance, hour))) {
      for (const key of taken) await giveBack(db, key, hour);
      return false;
    }
    taken.push(allowance.key);
  }
  return true;
}

export function networkOf(address: string): string {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  if (!address.includes(':')) return address;
  const [head, tail] = address.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}

export async function addressKey(db: SqlDatabase, address: string, now: Date): Promise<string> {
  const day = now.toISOString().slice(0, 10);
  await db.prepare('DELETE FROM address_salt WHERE day < ?').bind(day).run();
  await db.prepare('INSERT INTO address_salt (day, value) VALUES (?, ?) ON CONFLICT (day) DO NOTHING').bind(day, crypto.randomUUID()).run();
  const salt = await db.prepare('SELECT value FROM address_salt WHERE day = ?').bind(day).first<{ value: string }>();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt!.value}|${networkOf(address)}`));
  return `address:${[...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}
