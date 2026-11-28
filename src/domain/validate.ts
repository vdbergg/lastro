import type { DocumentVersion } from './corpus';
import { isIsoDate, nextDay, overlaps } from './dates';

export function validateCorpus(docs: DocumentVersion[]): string[] {
  const problems: string[] = [];
  for (const doc of docs) problems.push(...validateDocument(doc));
  if (problems.length > 0) return problems;
  problems.push(...validateTimelines(docs));
  problems.push(...validateDependencies(docs));
  problems.push(...validatePriorities(docs));
  return problems;
}

function validatePriorities(docs: DocumentVersion[]): string[] {
  const problems = new Set<string>();
  const documents = new Set(docs.map((doc) => doc.document));
  for (const doc of docs) {
    for (const target of doc.items.flatMap((item) => item.prevailsOver)) {
      if (target === doc.document) {
        problems.add(`${doc.source}: declares priority over its own document`);
      } else if (!documents.has(target)) {
        problems.add(`${doc.source}: declares priority over unknown document ${target}`);
      } else if (
        docs.some(
          (other) =>
            other.document === target &&
            other.items.some((item) => item.prevailsOver.includes(doc.document)) &&
            overlaps(doc.validFrom!, doc.validUntil, other.validFrom!, other.validUntil),
        )
      ) {
        problems.add(`${doc.source}: ${doc.document} and ${target} both declare priority over each other`);
      }
    }
  }
  return [...problems];
}

function validateDocument(doc: DocumentVersion): string[] {
  const problems: string[] = [];
  const at = doc.source;
  if (!doc.document) problems.push(`${at}: missing document id`);
  if (!Number.isInteger(doc.version) || doc.version < 1) problems.push(`${at}: invalid version`);
  if (!doc.title.includes('FICTÍCIO')) problems.push(`${at}: title is not marked FICTÍCIO`);
  if (!doc.heading.includes('FICTÍCIO')) problems.push(`${at}: heading is not marked FICTÍCIO`);
  if (doc.validFrom === null) problems.push(`${at}: missing valid_from, its items have no validity`);
  else if (!isIsoDate(doc.validFrom)) problems.push(`${at}: invalid valid_from "${doc.validFrom}"`);
  if (doc.validUntil !== null && !isIsoDate(doc.validUntil)) problems.push(`${at}: invalid valid_until "${doc.validUntil}"`);
  if (doc.validFrom && doc.validUntil && doc.validUntil < doc.validFrom) problems.push(`${at}: valid_until before valid_from`);
  if (doc.items.length === 0) problems.push(`${at}: no items`);
  const seen = new Set<string>();
  for (const item of doc.items) {
    if (seen.has(item.number)) problems.push(`${at}: duplicate item ${item.number}`);
    seen.add(item.number);
    if (!item.text) problems.push(`${at}: item ${item.number} has no text`);
  }
  return problems;
}

function validateTimelines(docs: DocumentVersion[]): string[] {
  const problems: string[] = [];
  for (const [document, versions] of Map.groupBy(docs, (doc) => doc.document)) {
    const numbers = versions.map((version) => version.version);
    for (const number of new Set(numbers.filter((value, index) => numbers.indexOf(value) !== index))) {
      problems.push(`${document}: version ${number} appears more than once`);
    }
    for (const version of versions.filter((candidate) => candidate.supersedes !== null && !numbers.includes(candidate.supersedes))) {
      problems.push(`${version.source}: supersedes version ${version.supersedes}, which does not exist`);
    }
  }
  const byDocument = Map.groupBy(docs.filter((doc) => doc.validFrom), (doc) => doc.document);
  for (const [document, versions] of byDocument) {
    const sorted = versions.toSorted((a, b) => a.validFrom!.localeCompare(b.validFrom!));
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const [a, b] = [sorted[i], sorted[j]];
        if (overlaps(a.validFrom!, a.validUntil, b.validFrom!, b.validUntil)) {
          problems.push(`${document}: versions ${a.version} and ${b.version} are both valid on ${b.validFrom}`);
        }
      }
      const [current, next] = [sorted[i], sorted[i + 1]];
      if (next && current.validUntil && nextDay(current.validUntil) !== next.validFrom) {
        problems.push(`${document}: version ${next.version} must start the day after version ${current.version} ends`);
      }
      if (next && next.supersedes !== current.version) {
        problems.push(`${document}: version ${next.version} must declare supersedes: ${current.version}`);
      }
    }
  }
  return problems;
}

function validateDependencies(docs: DocumentVersion[]): string[] {
  const problems = new Set<string>();
  for (const doc of docs) {
    if (!doc.validFrom) continue;
    const within = (day: string) => day >= doc.validFrom! && (doc.validUntil === null || day <= doc.validUntil);
    for (const item of doc.items) {
      for (const ref of item.dependsOn) {
        const targets = docs.filter((target) => target.document === ref.document && target.validFrom);
        const days = new Set(
          [doc.validFrom, ...targets.flatMap((target) => [target.validFrom!, ...(target.validUntil ? [nextDay(target.validUntil)] : [])])].filter(within),
        );
        for (const day of days) {
          const target = targets.find((candidate) => overlaps(candidate.validFrom!, candidate.validUntil, day, day));
          if (!target) {
            problems.add(`${doc.source}: item ${item.number} depends on ${ref.document}#${ref.item}, which has no version in force on ${day}`);
          } else if (!target.items.some((candidate) => candidate.number === ref.item)) {
            problems.add(`${doc.source}: item ${item.number} depends on ${ref.document}#${ref.item}, missing in ${target.source}`);
          }
        }
      }
    }
  }
  return [...problems];
}
