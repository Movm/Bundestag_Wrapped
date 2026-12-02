import { memo, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Slide } from '@/design-system/components/Slide';
import { Arrow } from '@/components/promo/PromoStory';
import { useOptionalEdition } from '@/edition/EditionProvider';
import { editionPath, editionSurface } from '@/edition/surface';
import { useSpeakerIndex, useSpeakerPortraits } from '@/hooks/useDataQueries';
import { assetUrl } from '@/lib/site';
import { useReducedMotion } from 'motion/react';
import { StoryContext } from '@/components/main-wrapped/StoryContext';
import { useSlideEffectsActive } from '@/components/main-wrapped/SlideEffectsContext';

/** Chosen by hand: swiped away one per group, the last one is the match. */
const DECK = ['jens-spahn', 'katharina-droege', 'lars-klingbeil', 'philipp-amthor'] as const;
const MATCH = DECK[DECK.length - 1];
const SCORE = 94;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

type Phase = 'deck' | 'match' | 'done';

/**
 * Perfect Match as a dating app: a stack of MPs, three swiped away, the fourth
 * liked; its photo flies into the match screen next to "Du". Only planned when
 * the edition ships match data.
 */
export const MatchSlide = memo(function MatchSlide() {
  const surface = editionSurface(useOptionalEdition());
  const { data: index } = useSpeakerIndex();
  const portraits = useSpeakerPortraits([...DECK]);
  const effects = useSlideEffectsActive();
  const { readingMode } = useContext(StoryContext);
  const instant = Boolean(useReducedMotion()) || readingMode;
  const settled = Boolean(index) && DECK.every(slug => portraits[slug] !== undefined);

  const [gone, setGone] = useState(0);
  const [phase, setPhase] = useState<Phase>('deck');
  const [pressed, setPressed] = useState<'nope' | 'like' | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const face = useRef<HTMLDivElement>(null);
  const played = useRef(false);

  useEffect(() => {
    if (instant && settled) { setGone(DECK.length - 1); setPhase('done'); }
  }, [instant, settled]);

  useEffect(() => {
    if (instant || !settled || !effects || played.current) return;
    played.current = true;
    let cancelled = false;
    const press = async (button: 'nope' | 'like') => { setPressed(button); await sleep(160); setPressed(null); };
    (async () => {
      await sleep(1200);
      for (let k = 0; k < DECK.length - 1 && !cancelled; k++) {
        void press('nope');
        await cards.current[k]?.animate(
          [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-140%) rotate(-22deg)', opacity: 0 }],
          { duration: 440, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' },
        ).finished;
        setGone(k + 1);
        await sleep(520 - k * 70);
      }
      await sleep(350);
      await press('like');
      if (cancelled) return;
      await fly();
      await sleep(1600);
      if (!cancelled) setPhase('done');
    })();
    return () => { cancelled = true; };
  }, [instant, settled, effects]);

  /** The liked card shrinks into the round portrait of the match screen. */
  async function fly() {
    const card = cards.current[DECK.length - 1];
    const box = stage.current?.getBoundingClientRect();
    const to = face.current?.getBoundingClientRect();
    if (!card || !box || !to || !stage.current) return;
    const from = card.getBoundingClientRect();
    const flyer = card.cloneNode(true) as HTMLDivElement;
    flyer.className = 'ds-swipe__flyer';
    flyer.replaceChildren();
    stage.current.append(flyer);
    card.style.opacity = '0';
    setPhase('match');
    const at = (r: DOMRect, radius: string, rotate: string) => ({
      left: `${r.left - box.left}px`, top: `${r.top - box.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: radius, rotate,
    });
    await flyer.animate(
      [at(from, getComputedStyle(card).borderRadius, '0deg'), at(to, `${to.width / 2}px`, '6deg')],
      { duration: 700, easing: 'cubic-bezier(.3,1.1,.4,1)', fill: 'forwards' },
    ).finished;
    flyer.remove();
  }

  const speakers = new Map(index?.speakers.map(speaker => [speaker.slug, speaker]));
  const photo = (slug: string) => portraits[slug] ? `url("${assetUrl(portraits[slug]!.thumbnailUrl ?? portraits[slug]!.url)}")` : undefined;
  const count = index ? `${index.speakers.length.toLocaleString('de-DE')} Abgeordnete.` : 'Alle Abgeordneten.';
  const credits = [...new Set(DECK.map(slug => portraits[slug]?.credit).filter(Boolean))].join(' · ');

  return (
    <Slide shapes={false} className="ds-swipe">
      <div ref={stage} className="ds-swipe__stage" data-phase={phase}>
        <div className="ds-swipe__a" aria-hidden={phase !== 'deck' || undefined} inert={phase !== 'deck'}>
          <h2 className="ds-display ds-display--lg ds-swipe__title">
            <span className="ds-swipe__count">{count}</span>
            <span>Wer tickt <span className="ds-promo__accent">wie du?</span></span>
          </h2>
          <div className="ds-swipe__deck" aria-hidden="true">
            {settled && DECK.map((slug, i) => {
              const pos = i - gone;
              const speaker = speakers.get(slug);
              return (
                <div
                  key={slug}
                  ref={el => { cards.current[i] = el; }}
                  className="ds-swipe__card"
                  data-pos={pos < 0 ? 'gone' : pos < 3 ? pos : 'hidden'}
                  style={{ backgroundImage: photo(slug) }}
                >
                  {speaker && <span className="ds-swipe__name">{speaker.name}<small>{speaker.party}</small></span>}
                </div>
              );
            })}
            <div className="ds-swipe__btns">
              <span className="ds-swipe__btn ds-swipe__btn--nope" data-pressed={pressed === 'nope' || undefined}>✕</span>
              <span className="ds-swipe__btn ds-swipe__btn--like" data-pressed={pressed === 'like' || undefined}>♥</span>
            </div>
          </div>
        </div>

        <div className="ds-swipe__b">
          <div className="ds-swipe__pair" aria-hidden="true">
            <div className="ds-swipe__face ds-swipe__face--you">Du</div>
            <span className="ds-swipe__btn ds-swipe__btn--like ds-swipe__heart">♥</span>
            <div ref={face} className="ds-swipe__face ds-swipe__face--mp" style={{ backgroundImage: photo(MATCH) }} />
            <span className="ds-swipe__score">{SCORE} %</span>
          </div>
          <h2 className="ds-display ds-display--lg ds-swipe__later">It’s a <span className="ds-promo__accent">Match!</span></h2>
          <p className="ds-promo__lead ds-swipe__later">Irgendwo im Bundestag spricht jemand genau deine Sprache. Finde deine Abgeordneten in ein paar Klicks.</p>
          <div className="ds-swipe__later">
            <Link to={editionPath(surface, 'perfect-match')} className="ds-promo__cta" tabIndex={phase === 'deck' ? -1 : undefined}>Match finden<Arrow /></Link>
          </div>
        </div>
        {credits && <p className="ds-promo__credit ds-swipe__credit">Fotos: {credits}</p>}
      </div>
    </Slide>
  );
});
