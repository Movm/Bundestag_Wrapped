import { describe, expect, it } from 'vitest';
import preview2026 from '../../public/data/2026/final/wrapped.json';
import type { YearOverYearAnalysis } from '@/generated/wrapped-contract-v1';
import { signatureShiftStory } from './signature-shifts';

const yoy = (preview2026 as unknown as { yearOverYear: YearOverYearAnalysis }).yearOverYear;
const party = (name: string) => {
  const entry = yoy.signatureWords.find(item => item.party === name);
  if (!entry) throw new Error(`no signature words for ${name}`);
  return [...entry.risers, ...entry.fallers];
};
const movement = (name: string, word: string) => party(name).find(item => item.word === word);

describe('the signature word shifts against 2025 on the 2026 preview data', () => {
  it('has a story for the baseline edition', () => {
    expect(yoy.baseline.editionId).toBe('2025');
    expect(signatureShiftStory(yoy.baseline.editionId)?.shifts.map(shift => [shift.keyword, shift.trend])).toEqual([
      ['Europa', 'down'], ['Klimakrise', 'up'], ['Sicherheit', 'up'],
    ]);
  });

  it('Europa left the top five of Union and SPD while the topic rose to second place', () => {
    expect(movement('CDU/CSU', 'europa')).toMatchObject({ currentRank: null });
    expect(movement('SPD', 'europa')).toMatchObject({ currentRank: null });
    expect(yoy.topics.find(topic => topic.label === 'europa')).toMatchObject({ currentRank: 2, previousRank: 3 });
  });

  it('the Greens moved from Klimaschutz to Klimakrise', () => {
    expect(movement('GRÜNE', 'klimakrise')).toMatchObject({ currentRank: 1 });
    expect(movement('GRÜNE', 'klimaschutz')).toMatchObject({ currentRank: null });
  });

  it('Aufrüstung and NATO are new', () => {
    expect(movement('DIE LINKE', 'aufrüstung')).toMatchObject({ currentRank: 1, previousRank: null });
    expect(movement('CDU/CSU', 'nato')).toMatchObject({ previousRank: null });
  });

  it('tells no story for an unknown baseline', () => {
    expect(signatureShiftStory('2024')).toBeUndefined();
  });
});
