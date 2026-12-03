import type { Mention } from '@/generated/wrapped-contract-v1';

/** What stands out when the typical words of each faction are compared with the baseline edition. */
export type SignatureShiftStory = Pick<Mention, 'background' | 'source'>;

/** Written per baseline edition; every claim is checked against the edition data in the test. */
const STORIES: Record<string, SignatureShiftStory> = {
  '2025': {
    background: [
      'Drei Verschiebungen fallen auf.',
      'Europa ist kein Erkennungszeichen mehr. 2025 zählte „Europa“ bei Union und SPD zu den fünf typischsten Wörtern, 2026 bei keiner der beiden. Als Thema steigt Europa und Außenpolitik dagegen auf Platz 2.',
      'Die Grünen reden von der Klimakrise. „Klimakrise“ steigt auf Platz 1, „Klimaschutz“ fällt aus den Top 5.',
      'Sicherheit rückt nach vorn. „Aufrüstung“ ist neu auf Platz 1 bei der Linken, „NATO“ neu in den Top 5 der Union.',
    ],
    source: 'Typische Wörter je Fraktion, Plenarprotokolle 2025 und 2026',
  },
};

export function signatureShiftStory(baselineEditionId: string): SignatureShiftStory | undefined {
  return STORIES[baselineEditionId];
}
