import type { ItemRef } from './corpus';
import type { Lookup } from './validity';

export type Precedence =
  | { kind: 'prevails'; prevails: ItemRef; over: ItemRef; basis: ItemRef }
  | { kind: 'conflict-without-priority'; items: [ItemRef, ItemRef] };

export function precedence(a: ItemRef, b: ItemRef, lookup: Lookup): Precedence {
  for (const [winner, loser] of [
    [a, b],
    [b, a],
  ]) {
    const basis = lookup(winner)?.version.items.find((item) => item.prevailsOver.includes(loser.document));
    if (basis) return { kind: 'prevails', prevails: winner, over: loser, basis: { document: winner.document, item: basis.number } };
  }
  return { kind: 'conflict-without-priority', items: [a, b] };
}
