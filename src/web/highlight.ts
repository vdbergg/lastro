export interface Segment {
  text: string;
  marked: boolean;
}

export function highlight(text: string, quotes: string[]): Segment[] {
  const ranges = quotes
    .map((quote) => [text.indexOf(quote), text.indexOf(quote) + quote.length] as const)
    .filter(([start]) => start >= 0)
    .toSorted((a, b) => a[0] - b[0]);
  const segments: Segment[] = [];
  let cursor = 0;
  for (const [start, end] of ranges) {
    if (start > cursor) segments.push({ text: text.slice(cursor, start), marked: false });
    if (end > cursor) segments.push({ text: text.slice(Math.max(start, cursor), end), marked: true });
    cursor = Math.max(cursor, end);
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), marked: false });
  return segments;
}
