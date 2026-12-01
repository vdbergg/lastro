import type { DocumentVersion, IsoDate, ItemRef } from '../domain/corpus';
import { at, inForce, type Located } from '../domain/validity';

export type RequestState = { state: 'open' } | { state: 'resolved'; by: Located; since: IsoDate };

export function stateOn(corpus: DocumentVersion[], resolvedBy: ItemRef | null, date: IsoDate): RequestState {
  const by = resolvedBy && at(corpus, date)(resolvedBy);
  if (!resolvedBy || !by) return { state: 'open' };
  const since = corpus
    .filter((version) => version.document === resolvedBy.document && version.validFrom !== null && version.validFrom <= date)
    .filter((version) => version.items.some((item) => item.number === resolvedBy.item))
    .map((version) => version.validFrom!)
    .toSorted()[0];
  return { state: 'resolved', by, since };
}

export function queueOn<R extends { asked: IsoDate }>(requests: R[], date: IsoDate): R[] {
  return requests.filter((request) => request.asked <= date).toSorted((a, b) => b.asked.localeCompare(a.asked));
}

export function documentsOn(corpus: DocumentVersion[], date: IsoDate): DocumentVersion[] {
  return corpus.filter((version) => inForce(version, date));
}
