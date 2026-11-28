import type { DocumentVersion, IsoDate } from '../domain/corpus';

export type Relation = 'before' | 'current' | 'after';

export interface Band {
  version: number;
  from: IsoDate;
  until: IsoDate | null;
}

export interface RulerScale {
  min: IsoDate;
  max: IsoDate;
  bands: Band[];
}

const DAY_MS = 86_400_000;
const OPEN_END_DAYS = 90;

const toTime = (date: IsoDate) => Date.parse(`${date}T00:00:00Z`);
const fromTime = (time: number): IsoDate => new Date(time).toISOString().slice(0, 10);

export function dayIndex(scale: RulerScale, date: IsoDate): number {
  return Math.round((toTime(date) - toTime(scale.min)) / DAY_MS);
}

export function dateAt(scale: RulerScale, index: number): IsoDate {
  return fromTime(toTime(scale.min) + index * DAY_MS);
}

export function clamp(scale: RulerScale, date: IsoDate): IsoDate {
  return date < scale.min ? scale.min : date > scale.max ? scale.max : date;
}

export function bandAt(scale: RulerScale, date: IsoDate): Band | null {
  return scale.bands.find((band) => band.from <= date && (band.until === null || date <= band.until)) ?? null;
}

export function relation(band: Band, date: IsoDate): Relation {
  return band.from > date ? 'after' : band.until !== null && band.until < date ? 'before' : 'current';
}

export function rulerScale(corpus: DocumentVersion[], document: string): RulerScale {
  const versions = corpus.filter((version) => version.document === document && version.validFrom).toSorted((a, b) => a.validFrom!.localeCompare(b.validFrom!));
  const bands = versions.map((version): Band => ({ version: version.version, from: version.validFrom!, until: version.validUntil }));
  const last = bands[bands.length - 1];
  const max = last.until ?? fromTime(toTime(last.from) + (OPEN_END_DAYS - 1) * DAY_MS);
  return { min: bands[0].from, max, bands };
}

function addMonths(date: IsoDate, months: number): IsoDate {
  const [year, month, day] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return fromTime(Date.UTC(year, month - 1 + months, Math.min(day, lastDay)));
}

export function keyTarget(scale: RulerScale, key: string, date: IsoDate): IsoDate | null {
  const starts = scale.bands.map((band) => band.from);
  const target =
    key === 'ArrowRight' || key === 'ArrowUp'
      ? addMonths(date, 1)
      : key === 'ArrowLeft' || key === 'ArrowDown'
        ? addMonths(date, -1)
        : key === 'PageUp'
          ? (starts.find((start) => start > date) ?? scale.max)
          : key === 'PageDown'
            ? (starts.findLast((start) => start < date) ?? scale.min)
            : key === 'Home'
              ? scale.min
              : key === 'End'
                ? scale.max
                : null;
  return target === null ? null : clamp(scale, target);
}
