import type { DocumentVersion, IsoDate, ItemRef } from './corpus';
import type { Impact } from './revision';
import type { Period } from './validity';

export interface VersionedRef extends ItemRef {
  version: number;
}

export interface Sentence {
  source: VersionedRef;
  text: string;
}

export interface Question {
  text: string;
  date: IsoDate;
}

export type Decision = 'yes' | 'no' | 'depends' | 'not-covered';

export type GapReason = 'no-evidence' | 'conflict-without-priority' | 'advice-request' | 'manipulation-attempt';

export interface Gap {
  question: Question;
  reason: GapReason;
  conflict: [VersionedRef, VersionedRef] | null;
  status: 'open' | 'resolved' | 'discarded';
}

export interface Answer {
  question: Question;
  decision: Decision;
  summary: string;
  citations: Sentence[];
  notCovered: string[];
  dependsOn: VersionedRef[];
  validity: Period;
  corpusHash: string;
  configHash: string;
  gap: Gap | null;
}

export interface Revision {
  version: DocumentVersion;
  state: 'proposed' | 'published';
}

export interface Rehearsal {
  date: IsoDate;
  affected: { answer: Answer; impact: Impact }[];
  unaffected: Answer[];
}
