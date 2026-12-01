import type { DocumentVersion, IsoDate, ItemRef } from '../domain/corpus';
import { previousDay } from '../domain/dates';
import { at, type Lookup } from '../domain/validity';
import { changesBetween, type Change } from './review';

export interface Probe {
  id: string;
  cited: ItemRef[];
}

export interface Outcome<P extends Probe> {
  probe: P;
  changes: Change[];
}

export function upcoming(corpus: DocumentVersion[], date: IsoDate): DocumentVersion[] {
  return corpus
    .filter((version) => version.validFrom !== null && version.validFrom > date)
    .toSorted((a, b) => a.validFrom!.localeCompare(b.validFrom!) || a.document.localeCompare(b.document));
}

export function rehearse<P extends Probe>(corpus: DocumentVersion[], proposal: DocumentVersion, probes: P[]): Outcome<P>[] {
  const before = at(corpus, previousDay(proposal.validFrom!));
  const after: Lookup = (ref) => {
    if (ref.document !== proposal.document) return before(ref);
    const item = proposal.items.find((candidate) => candidate.number === ref.item);
    return item ? { version: proposal, item } : null;
  };
  return probes.map((probe) => ({ probe, changes: changesBetween(probe.cited, before, after) }));
}
