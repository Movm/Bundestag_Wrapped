import { describe, expect, it } from 'vitest';
import preview2026 from '../../public/data/2026/preview-2026-11-30/wrapped.json';
import type { YouthLanguageAnalysis } from '@/generated/wrapped-contract-v1';
import { currentJugendwort, youthWordStory } from './youth-words';

const youth = (preview2026 as unknown as { yearOverYear: { youthLanguage: YouthLanguageAnalysis } }).yearOverYear.youthLanguage;

describe('the story behind the Jugendwort on the 2026 preview data', () => {
  it('finds „Ragebait“ as the current Jugendwort and tells its story with both sources', () => {
    const word = currentJugendwort(youth);
    expect(word?.word).toBe('ragebait');
    const story = youthWordStory(word?.word ?? '');
    expect(story?.background.join(' ')).toContain('Awet Tesfaiesus');
    expect(story?.background.join(' ')).toContain('Marcel Emmerich');
    expect(story?.source).toContain('21/58');
    expect(story?.source).toContain('21/104');
  });

  it('tells no story for a word without one', () => {
    expect(youthWordStory('peak')).toBeUndefined();
  });
});
