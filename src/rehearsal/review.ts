import type { DocumentVersion, IsoDate, ItemRef } from '../domain/corpus';
import { impactOf } from '../domain/revision';
import { at, type Located } from '../domain/validity';

export interface Change {
  ref: ItemRef;
  link: 'direct' | 'indirect';
  before: Located | null;
  after: Located | null;
}

export function changesSince(corpus: DocumentVersion[], cited: ItemRef[], given: IsoDate, today: IsoDate): Change[] {
  const before = at(corpus, given);
  const after = at(corpus, today);
  const { direct, indirect } = impactOf(cited, before, after);
  const change = (link: Change['link']) => (ref: ItemRef): Change => ({ ref, link, before: before(ref), after: after(ref) });
  return [...direct.map(change('direct')), ...indirect.map(change('indirect'))];
}
