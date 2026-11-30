import { memo } from 'react';
import { Slide } from '@/design-system/components/Slide';
import { MpMatchStory } from '@/components/promo/MpMatchStory';
import { FINALE_MP } from '@/components/slides/NextSlide';

/** After the MP Wrapped promo: the same MP's own Perfect Match, then the viewer's. Only planned when the edition ships match data. */
export const MatchSlide = memo(function MatchSlide() {
  return (
    <Slide shapes={false} className="ds-match">
      <MpMatchStory slug={FINALE_MP} voice="they" />
    </Slide>
  );
});
