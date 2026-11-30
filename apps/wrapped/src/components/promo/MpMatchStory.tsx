import { useMemo } from 'react';
import { useOptionalEdition } from '@/edition/EditionProvider';
import { editionPath, editionSurface } from '@/edition/surface';
import { useMatchData, useSpeakerPortraits } from '@/hooks/useDataQueries';
import { genitive } from '@/lib/mdb-quiz';
import { mpPerfectMatch } from '@/lib/perfect-match';
import { assetUrl } from '@/lib/site';
import { PromoEnd, StoryCard } from './PromoStory';
import { fit, usePromoSteps } from './usePromoSteps';

const DURATIONS = [2100, 3200] as const;

interface MpMatchStoryProps {
  slug: string;
  /** "you": inside the MP's own Wrapped, which speaks to the MP; "they": anywhere else. */
  voice: 'you' | 'they';
}

/**
 * An MP's own Perfect Match, scored with their own answers (their group first,
 * their strongest topics and words, their spirit animal): their topics, then the
 * match with the real reasons, then the way to the viewer's own match.
 */
export function MpMatchStory({ slug, voice }: MpMatchStoryProps) {
  const surface = editionSurface(useOptionalEdition());
  const { data, isPending } = useMatchData();
  const result = useMemo(() => (data ? mpPerfectMatch(data, slug) : null), [data, slug]);
  const portrait = useSpeakerPortraits(result ? [result.match.slug] : [])[result?.match.slug ?? ''];
  const settled = !isPending && (!result || portrait !== undefined);
  const { step, done, instant } = usePromoSteps(DURATIONS, Boolean(result) && settled, settled);
  const name = data?.mps.find(mp => mp.slug === slug)?.name ?? '';
  const lastName = name.split(' ').at(-1) ?? name;
  const to = editionPath(surface, 'perfect-match');

  return (
    <div className="ds-promo__stage" data-done={done || undefined}>
      <div className="ds-promo__a ds-promo__scene" aria-hidden={done || undefined} inert={done}>
        {result && settled && (
          <>
            <h2 className="ds-display ds-display--lg ds-promo__title">
              Wer tickt wie <span className="ds-promo__accent ds-promo__name">{voice === 'you' ? 'du?' : `${name}?`}</span>
            </h2>
            <StoryCard step={step} durations={DURATIONS} panels={[
              <div key="topics" className="ds-story__panel ds-story__panel--topics">
                <span className="ds-story__kick">{voice === 'you' ? 'Deine Themen' : `${genitive(lastName)} Themen`}</span>
                {result.topics.map(topic => <span key={topic} className="ds-story__big" style={fit(topic)}>{topic}</span>)}
              </div>,
              <div key="match" className="ds-story__panel ds-story__panel--photo" data-photo={Boolean(portrait) || undefined}>
                {portrait && <img src={assetUrl(portrait.thumbnailUrl ?? portrait.url)} alt="" draggable={false} />}
                <span className="ds-story__score">{result.match.pct} %</span>
                <span className="ds-story__kick">{voice === 'you' ? 'Dein Perfect Match' : 'Perfect Match'}</span>
                <span className="ds-story__big" style={fit(result.match.name)}>{result.match.name}</span>
                <span className="ds-story__small">{result.match.party}</span>
                {result.reasons.length > 0 && (
                  <ul className="ds-story__reasons">{result.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
                )}
              </div>,
            ]} />
            {portrait && <p className="ds-promo__credit">Foto: {portrait.credit}</p>}
          </>
        )}
      </div>

      {done && (voice === 'you'
        ? <PromoEnd instant={instant} title={<>Perfect Match für <span className="ds-promo__accent">alle.</span></>} lead="Finde dein eigenes Perfect Match im Bundestag." to={to} cta="Finde es heraus" />
        : <PromoEnd instant={instant} title={<>Und wer tickt <span className="ds-promo__accent">wie du?</span></>} lead="Finde dein Perfect Match im Bundestag." to={to} cta="Finde es heraus" />)}
    </div>
  );
}
