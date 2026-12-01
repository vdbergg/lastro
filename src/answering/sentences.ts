import type { DocumentVersion, IsoDate } from '../domain/corpus';
import type { Sentence } from '../domain/model';
import { inForce } from '../domain/validity';

export interface Numbered extends Sentence {
  id: string;
  documentTitle: string;
  itemTitle: string;
}

const BOUNDARY = /(?<=[.!?])\s+(?=\p{Lu})/gu;
const LIMIT = /\bnão\s+(?:está\s+definid|defin|contém|descrev|equival|(?:é\s+)?uma\s+promessa)/iu;

export function sentencesOf(text: string): string[] {
  const starts = [0, ...[...text.matchAll(BOUNDARY)].map((match) => match.index + match[0].length)];
  const spans = starts.map((start, index) => [start, starts[index + 1] ?? text.length] as const);
  const merged = spans.reduce<[number, number][]>((kept, [start, end]) => {
    const last = kept.at(-1);
    if (last && !/\s/.test(text.slice(...last).trim())) last[1] = end;
    else kept.push([start, end]);
    return kept;
  }, []);
  return merged.map(([start, end]) => text.slice(start, end).trim()).filter((sentence) => sentence !== '');
}

export function isLimit(sentence: Sentence): boolean {
  return LIMIT.test(sentence.text);
}

export function sentencesInForce(corpus: DocumentVersion[], date: IsoDate): Numbered[] {
  return corpus
    .filter((version) => inForce(version, date))
    .flatMap((version) =>
      version.items.flatMap((item) =>
        sentencesOf(item.text).map((text, index) => ({
          id: `${version.document}/${item.number}/${index + 1}`,
          source: { document: version.document, item: item.number, version: version.version },
          text,
          documentTitle: version.title,
          itemTitle: item.title,
        })),
      ),
    );
}
