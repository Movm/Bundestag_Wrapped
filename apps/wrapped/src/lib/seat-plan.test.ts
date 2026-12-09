import { describe, expect, it } from 'vitest';
import { placeSeats } from './seat-plan';

// Same size and party mix as the 21st Bundestag, so every row of the hemicycle has seats.
const SIZES: [string, number][] = [['CDU/CSU', 208], ['AfD', 145], ['SPD', 112], ['GRÜNE', 86], ['DIE LINKE', 63], ['fraktionslos', 1]];
const people = SIZES.flatMap(([party, size]) => Array.from({ length: size }, (_, i) => ({ name: `Person ${party} ${String(i).padStart(3, '0')}`, party })));

describe('placeSeats', () => {
  const placed = placeSeats(people);

  it('gives every person exactly one seat', () => {
    expect(placed).toHaveLength(people.length);
    expect(new Set(placed.map(p => p.person)).size).toBe(people.length);
    expect(new Set(placed.map(p => `${p.x}/${p.y}`)).size).toBe(people.length);
  });

  it('seats the parties from left to right in plenary order', () => {
    const leftmost = (party: string) => Math.min(...placed.filter(p => p.person.party === party).map(p => p.x));
    const order = ['DIE LINKE', 'SPD', 'GRÜNE', 'CDU/CSU', 'AfD', 'fraktionslos'].map(leftmost);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('keeps positions inside the stage', () => {
    for (const seat of placed) {
      expect(seat.x).toBeGreaterThanOrEqual(0);
      expect(seat.x).toBeLessThanOrEqual(100);
      expect(seat.y).toBeGreaterThanOrEqual(0);
      expect(seat.y).toBeLessThanOrEqual(100);
    }
  });

  it('places any small number of people, down to one', () => {
    for (let count = 1; count <= 40; count++) {
      const few = placeSeats(people.slice(0, count));
      expect(few).toHaveLength(count);
      for (const seat of few) expect(Number.isFinite(seat.x) && Number.isFinite(seat.y)).toBe(true);
    }
  });
});
