import { memo } from 'react';
import { Slide } from '@/design-system/components/Slide';
import { PromoEnd, StoryCard } from '@/components/promo/PromoStory';
import { fit, usePromoSteps } from '@/components/promo/usePromoSteps';
import { useOptionalEdition } from '@/edition/EditionProvider';
import { editionPath, editionSurface } from '@/edition/surface';
import { useSpeakerData, useSpeakerIndex } from '@/hooks/useDataQueries';
import { assetUrl } from '@/lib/site';

/** Chosen by hand: whose Wrapped the finale plays in miniature, and whose Perfect Match follows. */
export const FINALE_MP = 'alexander-dobrindt';
const DURATIONS = [1900, 1900, 2100] as const;

/** "2.4× häufiger …" in German notation. */
const germanDecimals = (text: string) => text.replace(/(\d)\.(\d)/g, '$1,$2');

/**
 * Between "Das war …" and Perfect Match: one MP's Wrapped as a three panel
 * story (speeches, typical word, spirit animal), then the way to everyone else's.
 */
export const NextSlide = memo(function NextSlide() {
  const surface = editionSurface(useOptionalEdition());
  const { data: index } = useSpeakerIndex();
  const { data: mp, isPending } = useSpeakerData(FINALE_MP);
  const photo = mp?.profileImage ?? mp?.officialImage ?? null;
  const word = mp?.signatureQuiz?.options.find(option => option.isCorrect) ?? null;
  const animal = mp?.spiritAnimal ?? null;
  const { step, done, instant } = usePromoSteps(DURATIONS, Boolean(mp && photo && word && animal), !isPending);
  const count = index ? `Alle ${index.speakers.length.toLocaleString('de-DE')} Abgeordneten` : 'Alle Abgeordneten';

  return (
    <Slide shapes={false} className="ds-next">
      <div className="ds-promo__stage" data-done={done || undefined}>
        <div className="ds-promo__a ds-promo__scene" aria-hidden={done || undefined} inert={done}>
          {mp && photo && word && animal && (
            <>
              <h2 className="ds-display ds-display--lg ds-promo__title">Das Jahr von <span className="ds-promo__accent ds-promo__name">{mp.name}.</span></h2>
              <StoryCard step={step} durations={DURATIONS} panels={[
                <div key="speeches" className="ds-story__panel ds-story__panel--photo" data-photo>
                  <img src={assetUrl(photo.thumbnailUrl ?? photo.url)} alt="" draggable={false} />
                  <span className="ds-story__kick">{mp.name} · {mp.party}</span>
                  <span className="ds-story__big" style={fit(`${mp.speeches} Reden`)}>{mp.speeches} Reden</span>
                </div>,
                <div key="word" className="ds-story__panel ds-story__panel--word">
                  <span className="ds-story__kick">Typisch {mp.name.split(' ').at(-1)}</span>
                  <span className="ds-story__big" style={fit(word.text)}>{word.text}</span>
                  <span className="ds-story__small">{germanDecimals(mp.signatureQuiz!.explanationBundestag)}</span>
                </div>,
                <div key="animal" className="ds-story__panel ds-story__panel--animal">
                  <span className="ds-story__kick">Spirit Animal</span>
                  <span className="ds-story__emoji">{animal.emoji}</span>
                  <span className="ds-story__big" style={fit(animal.name)}>{animal.name}</span>
                </div>,
              ]} />
              <p className="ds-promo__credit">Foto: {photo.credit}</p>
            </>
          )}
        </div>
        {done && (
          <PromoEnd instant={instant} title={<>{count} haben so ein <span className="ds-promo__accent">Wrapped.</span></>}
            lead="Rate ihre Lieblingswörter und entdecke ihr ganzes Profil." to={editionPath(surface, 'abgeordnete')} cta="Alle Abgeordneten" />
        )}
      </div>
    </Slide>
  );
});
