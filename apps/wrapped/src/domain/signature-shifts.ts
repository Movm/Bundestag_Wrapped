/** One shift: the word or theme that moved, which way, and one sentence on what changed. */
export interface SignatureShift {
  keyword: string;
  trend: 'up' | 'down';
  text: string;
}

/** What stands out when the typical words of each faction are compared with the baseline edition. */
export interface SignatureShiftStory {
  title: string;
  shifts: SignatureShift[];
}

/** Written per baseline edition; every claim is checked against the edition data in the test. */
const STORIES: Record<string, SignatureShiftStory> = {
  '2025': {
    title: 'Drei Verschiebungen fallen auf.',
    shifts: [
      { keyword: 'Europa', trend: 'down', text: '2025 typisch für Union und SPD, 2026 bei keiner der beiden. Als Thema steigt es auf Platz 2.' },
      { keyword: 'Klimakrise', trend: 'up', text: 'Bei den Grünen auf Platz 1. „Klimaschutz“ fällt aus den Top 5.' },
      { keyword: 'Sicherheit', trend: 'up', text: '„Aufrüstung“ neu auf Platz 1 bei der Linken, „NATO“ neu in den Top 5 der Union.' },
    ],
  },
};

export function signatureShiftStory(baselineEditionId: string): SignatureShiftStory | undefined {
  return STORIES[baselineEditionId];
}
