import { isMap, isScalar, parseDocument as parseYaml } from 'yaml';

export type IsoDate = string;

export interface ItemRef {
  document: string;
  item: string;
}

export interface Item {
  number: string;
  title: string;
  text: string;
  dependsOn: ItemRef[];
  prevailsOver: string[];
}

export interface DocumentVersion {
  source: string;
  document: string;
  version: number;
  title: string;
  heading: string;
  validFrom: IsoDate | null;
  validUntil: IsoDate | null;
  supersedes: number | null;
  testCopy: string | null;
  preamble: string;
  items: Item[];
}

export class CorpusParseError extends Error {}

const HEADER_KEYS = new Set(['document', 'version', 'title', 'valid_from', 'valid_until', 'supersedes', 'depends', 'prevails', 'test_copy']);
const ITEM_HEADING = /^ {0,3}##[ \t]+(\d+(?:\.\d+)*)[ \t]+(.+)$/;
const TITLE = /^ {0,3}#[ \t]+(.+)$/;
const MARKUP = /^ {0,3}#/;

function parseRef(raw: string): ItemRef {
  const [document, item] = raw.split('#');
  if (!document || !item) throw new CorpusParseError(`invalid dependency "${raw}"`);
  return { document, item };
}

function optionalString(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
}

function readHeader(source: string, yaml: string): Record<string, unknown> {
  const parsed = parseYaml(yaml);
  if (parsed.errors.length > 0) throw new CorpusParseError(`${source}: ${parsed.errors[0].message}`);
  const header = (parsed.toJS() ?? {}) as Record<string, unknown>;
  const unknown = Object.keys(header).filter((key) => !HEADER_KEYS.has(key));
  if (unknown.length > 0) throw new CorpusParseError(`${source}: unknown header keys ${unknown.join(', ')}`);
  if (!('valid_until' in header)) throw new CorpusParseError(`${source}: missing valid_until, use null for open validity`);
  for (const field of ['depends', 'prevails']) {
    const node = parsed.get(field, true);
    if (node === undefined) continue;
    if (!isMap(node)) throw new CorpusParseError(`${source}: ${field} must map item numbers to lists`);
    if (node.items.some((pair) => !isScalar(pair.key) || typeof pair.key.value !== 'string')) {
      throw new CorpusParseError(`${source}: item numbers in ${field} must be quoted`);
    }
    const values = Object.values(header[field] as Record<string, unknown>);
    if (!values.every((value) => Array.isArray(value) && value.every((entry) => typeof entry === 'string'))) {
      throw new CorpusParseError(`${source}: ${field} must map item numbers to lists`);
    }
  }
  return header;
}

export function parseDocument(source: string, content: string): DocumentVersion {
  const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new CorpusParseError(`${source}: missing YAML header`);
  const header = readHeader(source, match[1]);
  const depends = (header.depends ?? {}) as Record<string, string[]>;
  const prevails = (header.prevails ?? {}) as Record<string, string[]>;

  let heading = '';
  const preamble: string[] = [];
  const items: Item[] = [];
  for (const line of match[2].split('\n')) {
    const item = line.match(ITEM_HEADING);
    const title = line.match(TITLE);
    if (item) {
      const number = item[1];
      items.push({ number, title: item[2].trim(), text: '', dependsOn: (depends[number] ?? []).map(parseRef), prevailsOver: prevails[number] ?? [] });
    } else if (title && !heading && items.length === 0 && preamble.length === 0) {
      heading = title[1].trim();
    } else if (MARKUP.test(line)) {
      throw new CorpusParseError(`${source}: heading is not a numbered item: "${line.trim()}"`);
    } else if (line.trim() === '') {
      continue;
    } else if (items.length === 0) {
      preamble.push(line.trim());
    } else {
      const last = items[items.length - 1];
      last.text = last.text ? `${last.text} ${line.trim()}` : line.trim();
    }
  }

  const numbers = new Set(items.map((item) => item.number));
  for (const [field, declared] of Object.entries({ depends, prevails })) {
    const orphans = Object.keys(declared).filter((number) => !numbers.has(number));
    if (orphans.length > 0) throw new CorpusParseError(`${source}: ${field} declared for missing items ${orphans.join(', ')}`);
  }

  return {
    source,
    document: String(header.document ?? ''),
    version: Number(header.version),
    title: String(header.title ?? ''),
    heading,
    validFrom: optionalString(header.valid_from),
    validUntil: optionalString(header.valid_until),
    supersedes: header.supersedes === undefined ? null : Number(header.supersedes),
    testCopy: optionalString(header.test_copy),
    preamble: preamble.join(' '),
    items,
  };
}

export function overlay(base: DocumentVersion[], replacements: DocumentVersion[]): DocumentVersion[] {
  const key = (doc: DocumentVersion) => `${doc.document}@${doc.version}`;
  const replaced = new Map(replacements.map((doc) => [key(doc), doc]));
  const kept = base.filter((doc) => !replaced.has(key(doc)));
  return [...kept, ...replacements];
}

export function refKey(ref: ItemRef): string {
  return `${ref.document}#${ref.item}`;
}

export async function corpusHash(files: { name: string; content: string }[]): Promise<string> {
  const sorted = files.toSorted((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const framed = sorted.map((file) => `${file.name.length}:${file.name}${file.content.length}:${file.content}`).join('');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(framed));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
