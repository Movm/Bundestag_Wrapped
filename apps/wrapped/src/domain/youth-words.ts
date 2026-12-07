import type { YouthLanguageAnalysis, YouthWordCount } from '@/generated/wrapped-contract-v1';

/** Plain-language meaning of a Jugendwort, where the edition explains it. */
const MEANINGS: Record<string, string> = {
  ragebait: 'Gemeint sind Inhalte, die absichtlich wütend machen sollen, um Aufmerksamkeit zu bekommen.',
};

export function youthWordMeaning(word: string): string | undefined {
  return MEANINGS[word.toLowerCase()];
}

export interface YouthWordStory {
  /** First line is the heading, the rest is the story (as in a mention's background). */
  background: string[];
  source: string;
}

/** How the Jugendwort fell in the plenary, where the edition tells it. */
const STORIES: Record<string, YouthWordStory> = {
  ragebait: {
    background: [
      'Zweimal fiel das Wort, beide Male als Vorwurf.',
      'Im Februar warnte Awet Tesfaiesus (Grüne) in der Debatte über den öffentlich-rechtlichen Rundfunk: Die sozialen Medien würden mit „Trollfarmen, Bots und Ragebaits“ überrannt.',
      'Im November nahm Marcel Emmerich (Grüne) Innenminister Alexander Dobrindt ins Visier. Nach den Protesten der Gen Z spreche er von „migrantischen Chaoten“, statt über Mieten, Bildung und Klimaschutz zu reden: „Er liefert Ragebait ab.“',
    ],
    source: 'Plenarprotokoll 21/58, 25.02.2026; Plenarprotokoll 21/104, 04.11.2026',
  },
};

export function youthWordStory(word: string): YouthWordStory | undefined {
  return STORIES[word.toLowerCase()];
}

/** The current Jugendwort: the lexicon marks it with a winner year (youth-words.json). */
export function currentJugendwort(youth: YouthLanguageAnalysis | undefined): YouthWordCount | undefined {
  return [...(youth?.words ?? [])]
    .filter(item => item.winnerYear !== undefined)
    .sort((a, b) => (b.winnerYear ?? 0) - (a.winnerYear ?? 0))[0];
}

export type YouthGeneration = 'genz' | 'older' | 'both';

/** "Dr. Fabian Fahl" and "Fabian Fahl" are the same person: titles are dropped. */
function personKey(name: string): string {
  return name.split(/\s+/).filter(part => part && !part.endsWith('.')).join(' ').toLocaleLowerCase('de-DE');
}

/**
 * Which generation said a word: Gen Z MPs (the edition's `generations.speakers`),
 * older MPs, or both. Everyone not listed as Gen Z counts as older; the pipeline
 * leaves out the few MPs without a known birth year (`unknownSpeakers`).
 */
export function youthGeneration(
  speakers: ReadonlyArray<{ name: string }>,
  genzSpeakers: ReadonlyArray<{ name: string }>,
): YouthGeneration | null {
  if (speakers.length === 0) return null;
  const genz = new Set(genzSpeakers.map(speaker => personKey(speaker.name)));
  const young = speakers.filter(speaker => genz.has(personKey(speaker.name))).length;
  if (young === 0) return 'older';
  return young === speakers.length ? 'genz' : 'both';
}
