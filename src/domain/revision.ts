import { refKey, type ItemRef } from './corpus';
import { withDependencies, type Lookup } from './validity';

export interface Impact {
  direct: ItemRef[];
  indirect: ItemRef[];
}

export function impactOf(cited: ItemRef[], before: Lookup, after: Lookup): Impact {
  const closure = new Map([...withDependencies(cited, before), ...withDependencies(cited, after)].map((ref) => [refKey(ref), ref]));
  const changed = [...closure.values()].filter((ref) => before(ref)?.item.text !== after(ref)?.item.text);
  const citedKeys = new Set(cited.map(refKey));
  return {
    direct: changed.filter((ref) => citedKeys.has(refKey(ref))),
    indirect: changed.filter((ref) => !citedKeys.has(refKey(ref))),
  };
}
