import { refKey, type DocumentVersion, type IsoDate, type Item, type ItemRef } from './corpus';
import { nextDay, previousDay } from './dates';

export interface Located {
  version: DocumentVersion;
  item: Item;
}

export type Lookup = (ref: ItemRef) => Located | null;

export interface Period {
  from: IsoDate | null;
  until: IsoDate | null;
}

export function inForce(version: DocumentVersion, date: IsoDate): boolean {
  return version.validFrom !== null && version.validFrom <= date && (version.validUntil === null || date <= version.validUntil);
}

export function at(corpus: DocumentVersion[], date: IsoDate): Lookup {
  return (ref) => {
    const version = corpus.find((candidate) => candidate.document === ref.document && inForce(candidate, date));
    const item = version?.items.find((candidate) => candidate.number === ref.item);
    return version && item ? { version, item } : null;
  };
}

export function withDependencies(refs: ItemRef[], lookup: Lookup): ItemRef[] {
  const seen = new Map<string, ItemRef>();
  const visit = (ref: ItemRef) => {
    if (seen.has(refKey(ref))) return;
    seen.set(refKey(ref), ref);
    lookup(ref)?.item.dependsOn.forEach(visit);
  };
  refs.forEach(visit);
  return [...seen.values()];
}

export function stablePeriod(corpus: DocumentVersion[], refs: ItemRef[], date: IsoDate): Period {
  const boundaries = new Set(
    corpus
      .filter((version) => version.validFrom)
      .flatMap((version) => (version.validUntil ? [version.validFrom!, nextDay(version.validUntil)] : [version.validFrom!])),
  );
  const state = (day: IsoDate) => {
    const lookup = at(corpus, day);
    return JSON.stringify(withDependencies(refs, lookup).map((ref) => [refKey(ref), lookup(ref)?.item.text ?? null]).sort());
  };
  const changes = [...boundaries].sort().filter((day) => state(day) !== state(previousDay(day)));
  const next = changes.find((day) => day > date);
  return { from: changes.findLast((day) => day <= date) ?? null, until: next ? previousDay(next) : null };
}
