import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDocument } from '../../src/domain/corpus';
import { bandAt, clamp, dateAt, dayIndex, keyTarget, relation, rulerScale } from '../../src/web/ruler';

const corpus = readdirSync('corpus/documents').map((name) => parseDocument(name, readFileSync(join('corpus/documents', name), 'utf8')));
const scale = rulerScale(corpus, 'regulamento');

describe('ruler scale', () => {
  it('has one band per version and ends 90 days into the open version', () => {
    expect(scale).toEqual({
      min: '2026-01-01',
      max: '2027-03-31',
      bands: [
        { version: 1, from: '2026-01-01', until: '2026-09-30' },
        { version: 2, from: '2026-10-01', until: '2026-12-31' },
        { version: 3, from: '2027-01-01', until: null },
      ],
    });
  });

  it.each([
    ['2026-09-30', ['current', 'after', 'after']],
    ['2026-10-01', ['before', 'current', 'after']],
    ['2027-01-01', ['before', 'before', 'current']],
  ])('labels every band relative to the chosen date %s', (date, expected) => {
    expect(scale.bands.map((band) => relation(band, date))).toEqual(expected);
  });

  it('maps dates to slider positions and back', () => {
    expect(dayIndex(scale, '2026-01-01')).toBe(0);
    expect(dateAt(scale, dayIndex(scale, '2026-10-01'))).toBe('2026-10-01');
    expect(dayIndex(scale, scale.max)).toBe(454);
  });

  it('finds the band of a date and clamps dates outside the scale', () => {
    expect(bandAt(scale, '2026-09-30')?.version).toBe(1);
    expect(bandAt(scale, '2026-10-01')?.version).toBe(2);
    expect(clamp(scale, '2025-06-01')).toBe('2026-01-01');
    expect(clamp(scale, '2030-01-01')).toBe('2027-03-31');
  });
});

describe('ruler keyboard', () => {
  it.each([
    ['ArrowRight', '2026-09-15', '2026-10-15'],
    ['ArrowUp', '2026-01-31', '2026-02-28'],
    ['ArrowLeft', '2026-10-15', '2026-09-15'],
    ['ArrowDown', '2026-01-20', '2026-01-01'],
    ['PageUp', '2026-09-15', '2026-10-01'],
    ['PageUp', '2026-10-01', '2027-01-01'],
    ['PageUp', '2027-02-01', '2027-03-31'],
    ['PageDown', '2026-10-15', '2026-10-01'],
    ['PageDown', '2026-10-01', '2026-01-01'],
    ['Home', '2026-10-15', '2026-01-01'],
    ['End', '2026-10-15', '2027-03-31'],
  ])('%s from %s goes to %s', (key, from, to) => {
    expect(keyTarget(scale, key, from)).toBe(to);
  });

  it('ignores other keys', () => {
    expect(keyTarget(scale, 'Enter', '2026-10-15')).toBeNull();
  });
});
