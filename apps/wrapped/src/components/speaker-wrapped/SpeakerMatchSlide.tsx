import type { SpeakerWrapped } from '@/data/speaker-wrapped';
import { Slide } from '@/design-system/components/Slide';
import { MpMatchStory } from '@/components/promo/MpMatchStory';

/** The MP's own Perfect Match, said to the MP like the rest of their Wrapped, then the way to the viewer's. */
export function SpeakerMatchSlide({ speaker }: { speaker: SpeakerWrapped }) {
  return (
    <Slide shapes={false}>
      <MpMatchStory slug={speaker.slug} voice="you" />
    </Slide>
  );
}
