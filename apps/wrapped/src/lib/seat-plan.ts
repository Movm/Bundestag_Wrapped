import { buildSeats } from '@/shared/cover/seats';

/** Plenary order from the left; anything not listed sits at the right end. */
const SEATING = ['DIE LINKE', 'SPD', 'GRÜNE', 'CDU/CSU', 'AfD'];

export interface PlacedSeat<T> {
  person: T;
  /** Position in % of a stage with aspect ratio 1 : 0.52 (same geometry as the cover). */
  x: number;
  y: number;
  /** The cover's left-to-right colour for this seat. */
  color: string;
}

function seatOrder(party: string): number {
  const index = SEATING.indexOf(party);
  return index === -1 ? SEATING.length : index;
}

/** Surname for sorting: last word, so "Dr. Bärbel Kofler" sorts under K. */
function surname(name: string): string {
  return name.trim().split(/\s+/).at(-1) ?? name;
}

/**
 * One seat per person: parties fill the hemicycle from left to right in plenary order,
 * and inside a party block people sit alphabetically from the inner row outwards.
 */
export function placeSeats<T extends { name: string; party: string }>(people: readonly T[]): PlacedSeat<T>[] {
  const seats = buildSeats(people.length).sort((a, b) => a.t - b.t || a.row - b.row);
  const ordered = [...people].sort((a, b) => seatOrder(a.party) - seatOrder(b.party) || a.party.localeCompare(b.party, 'de'));
  const placed: PlacedSeat<T>[] = [];
  let start = 0;
  while (start < ordered.length) {
    const party = ordered[start].party;
    let end = start;
    while (end < ordered.length && ordered[end].party === party) end++;
    const members = ordered.slice(start, end).sort((a, b) => surname(a.name).localeCompare(surname(b.name), 'de') || a.name.localeCompare(b.name, 'de'));
    const block = seats.slice(start, end).sort((a, b) => a.row - b.row || a.t - b.t);
    members.forEach((person, i) => placed.push({ person, x: block[i].x, y: block[i].y, color: block[i].color }));
    start = end;
  }
  return placed;
}
