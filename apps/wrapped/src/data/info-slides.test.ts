import { describe, expect, it } from 'vitest';
import { vocabularyIntro } from './intro-slides';

describe('vocabularyIntro', () => {
  const party = (name: string, word: string) => ({ party: name, signatureWords: [{ word, ratio: 2 }] }) as never;

  it('names a Grüne example word and the quiz group', () => {
    const intro = vocabularyIntro([party('SPD', 'zusammenarbeit'), party('GRÜNE', 'klimakrise')], 'SPD');
    expect(intro.subtitle).toBe('Bei „Klimakrise“ hast du vermutlich eine Vermutung. Aber wie sieht’s bei der SPD aus?');
  });

  it('takes another group’s word when the quiz is about the Grünen', () => {
    const intro = vocabularyIntro([party('GRÜNE', 'klimakrise'), party('AfD', 'landsleute')], 'GRÜNE');
    expect(intro.subtitle).toContain('„Landsleute“');
    expect(intro.subtitle).toContain('bei den Grünen');
  });
});
