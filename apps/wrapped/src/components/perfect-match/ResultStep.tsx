import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { AnimatePresence, animate, motion, useIsPresent, useMotionValue, useTransform, type PanInfo, type Variants } from 'motion/react';
import { ENTER } from '@/design-system/motion';
import { getPartyTone } from '@/lib/party-colors';
import { useSpeakerPortraits } from '@/hooks/useDataQueries';
import type { MatchResult } from '@/lib/perfect-match';
import { firstName, genitive } from '@/lib/mdb-quiz';
import { assetUrl, shareableUrl } from '@/lib/site';
import { playSound } from '@/lib/sounds';

type Portraits = ReturnType<typeof useSpeakerPortraits>;

/** "Dr. Saskia Ludwig" → "SL": first and last name, academic titles skipped. */
function initials(name: string): string {
  const parts = name.split(/\s+/).filter(part => part && !part.endsWith('.'));
  return [parts[0], parts.length > 1 ? parts.at(-1) : null].filter(Boolean).map(part => part![0]).join('').toLocaleUpperCase('de-DE');
}

const CARD_COLORS = [['var(--color-wr-pink)', 'var(--color-wr-ink)'], ['var(--color-wr-violet)', '#fff'], ['#fff', 'var(--color-wr-ink)']];
/** A throw past this distance (px) or speed (px/s) decides the card; anything less springs back. */
const SWIPE_DISTANCE = 110;
const SWIPE_SPEED = 500;
/** Cards drawn behind the top one. */
const STACK_DEPTH = 2;
/** The decided card flies off to the side it was sent to (`custom` = 1 right, -1 left). */
const FLY_OUT: Variants = {
  out: (dir: number) => ({ x: dir * 640, rotate: dir * 24, opacity: 0, transition: { duration: 0.32, ease: [0.23, 1, 0.32, 1] } }),
};

function cardStyle(match: MatchResult, index: number): CSSProperties {
  const [bg, ink] = CARD_COLORS[index] ?? CARD_COLORS[2];
  return { '--pm-card': bg, '--pm-card-ink': ink, '--pm-party': getPartyTone(match.party, 'dark') } as CSSProperties;
}

function MatchCardContent({ match, portraits, failed, onPhotoError }: { match: MatchResult; portraits: Portraits; failed: string[]; onPhotoError: (slug: string) => void }) {
  const photo = failed.includes(match.slug) ? null : portraits[match.slug];
  return (
    <>
      <div className="pm-match__visual" data-photo={Boolean(photo)} aria-hidden="true">
        {photo && <img className="pm-match__photo" src={assetUrl(photo.thumbnailUrl ?? photo.url)} alt="" loading="lazy" draggable={false} onError={() => onPhotoError(match.slug)} />}
        {!photo && <span className="pm-match__initials">{initials(match.name)}</span>}
        <span className="pm-match__pct">{match.pct}<span>%</span></span>
        {match.animal && <span className="pm-match__emoji">{match.animal.emoji}</span>}
      </div>
      {photo && <span className="pm-match__credit">Foto: {photo.credit}</span>}
      <div className="pm-match__body">
        <span className="pm-match__party">{match.party}</span>
        <span className="pm-match__name">{match.name}</span>
        <ul className="pm-match__reasons">
          {match.reasons.map(reason => <li key={reason}>{reason}</li>)}
        </ul>
      </div>
    </>
  );
}

/** The top card: follows the pointer on x, tilts with it and shows which way it will go. */
function SwipeCard({ match, rank, total, children, onDecide }: { match: MatchResult; rank: number; total: number; children: ReactNode; onDecide: (like: boolean) => void }) {
  // A card flying out is still mounted until its exit ends; it must not decide again.
  const present = useIsPresent();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-14, 14]);
  const likeOpacity = useTransform(x, [24, SWIPE_DISTANCE], [0, 1]);
  const skipOpacity = useTransform(x, [-SWIPE_DISTANCE, -24], [1, 0]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    // A fast flick wins over the distance, so a short throw back the other way counts.
    if (!present) return;
    const fast = Math.abs(info.velocity.x) > SWIPE_SPEED;
    if (fast || Math.abs(info.offset.x) >= SWIPE_DISTANCE) onDecide((fast ? info.velocity.x : info.offset.x) > 0);
    else animate(x, 0, { type: 'spring', stiffness: 500, damping: 32 });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!present || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    onDecide(event.key === 'ArrowRight');
  };

  return (
    <motion.div
      className="pm-swipe__card"
      style={{ x, rotate, zIndex: STACK_DEPTH + 1 }}
      drag={present ? 'x' : false}
      inert={!present}
      whileDrag={{ scale: 1.03, cursor: 'grabbing' }}
      onDragStart={() => playSound('lift')}
      onDragEnd={onDragEnd}
      tabIndex={0}
      role="group"
      aria-roledescription="Karte"
      aria-label={`Platz ${rank} von ${total}: ${match.name}, ${match.party}, ${match.pct} Prozent Übereinstimmung. Pfeil rechts merkt, Pfeil links überspringt.`}
      onKeyDown={onKeyDown}
    >
      {children}
      <motion.span className="pm-swipe__stamp pm-swipe__stamp--like" style={{ opacity: likeOpacity }} aria-hidden="true">Merken</motion.span>
      <motion.span className="pm-swipe__stamp pm-swipe__stamp--skip" style={{ opacity: skipOpacity }} aria-hidden="true">Weiter</motion.span>
    </motion.div>
  );
}

/** Step 5: the top matches as a swipeable stack, best percentage on top; then the liked ones. */
export function ResultStep({ matches, profileUrl, onRestart }: { matches: MatchResult[]; profileUrl: (slug: string) => string; onRestart: () => void }) {
  const route = useLocation();
  const [index, setIndex] = useState(0);
  const [liked, setLiked] = useState<string[]>([]);
  const [direction, setDirection] = useState(1);
  const [announce, setAnnounce] = useState('');
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState<string[]>([]);
  const portraits = useSpeakerPortraits(matches.map(match => match.slug));
  const onPhotoError = (slug: string) => setFailed(list => [...list, slug]);

  const decide = (like: boolean) => {
    const match = matches[index];
    if (!match) return;
    playSound(like ? 'drop' : 'whoosh');
    setDirection(like ? 1 : -1);
    if (like) setLiked(list => [...list, match.slug]);
    setAnnounce(`${match.name} ${like ? 'gemerkt' : 'übersprungen'}`);
    if (index + 1 >= matches.length) { playSound('match'); window.scrollTo(0, 0); }
    setIndex(index + 1);
  };

  const done = index >= matches.length;
  const kept = matches.filter(match => liked.includes(match.slug));
  const shown = kept.length ? kept : matches;

  const share = async () => {
    const [first] = shown;
    const text = first ? `Mein Perfect Match im Bundestag: ${first.name} (${first.party}), ${first.pct} %.` : 'Mein Perfect Match im Bundestag';
    const url = shareableUrl(route.pathname, route.search);
    if (navigator.share) {
      try { await navigator.share({ title: 'Bundestag Wrapped', text, url }); } catch { /* dismissed */ }
      return;
    }
    try { await navigator.clipboard.writeText(`${text} ${url}`); setNote('Ergebnis kopiert'); } catch { setNote('Kopieren nicht möglich'); }
  };

  const weights = <p className="pm__note">Prozent = Übereinstimmung mit deinen Antworten: Fraktion 35 %, Themen 30 %, Wörter 25 %, Spirit Animal 10 %.</p>;

  if (!done) {
    const stack = matches.slice(index, index + STACK_DEPTH + 1);
    return (
      <>
        <motion.div variants={ENTER.rise} className="pm-swipe__head">
          <h1 className="pm-result__title">It’s a <span>Match.</span></h1>
          <p className="pm-words__count m-0" aria-label={`Karte ${index + 1} von ${matches.length}`}>{index + 1}<span>/{matches.length}</span></p>
        </motion.div>
        <p className="pm__hint m-0">Beste Übereinstimmung zuerst. Rechts wischen merkt, links geht’s weiter.<span className="pm__kbd"> Mit der Tastatur: Karte fokussieren, dann Pfeil rechts oder links.</span></p>
        <motion.div variants={ENTER.rise} className="pm-swipe">
          <AnimatePresence initial={false} custom={direction}>
            {stack.map((match, depth) => {
              const rank = index + depth + 1;
              const content = (
                <div className="pm-match" style={cardStyle(match, rank - 1)}>
                  <span className="pm-swipe__rank" aria-hidden="true">#{rank}</span>
                  <MatchCardContent match={match} portraits={portraits} failed={failed} onPhotoError={onPhotoError} />
                </div>
              );
              if (depth === 0) {
                return (
                  <motion.div
                    key={match.slug}
                    className="pm-swipe__slot"
                    custom={direction}
                    initial={{ scale: 1 - STACK_DEPTH * 0.05, y: STACK_DEPTH * 14 }}
                    animate={{ scale: 1, y: 0 }}
                    variants={FLY_OUT}
                    exit="out"
                    style={{ zIndex: STACK_DEPTH + 1 }}
                  >
                    <SwipeCard match={match} rank={rank} total={matches.length} onDecide={decide}>{content}</SwipeCard>
                  </motion.div>
                );
              }
              return (
                <motion.div
                  key={match.slug}
                  className="pm-swipe__slot"
                  aria-hidden="true"
                  initial={false}
                  animate={{ scale: 1 - depth * 0.05, y: depth * 14 }}
                  style={{ zIndex: STACK_DEPTH + 1 - depth }}
                >
                  {content}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </motion.div>
        <div className="pm-swipe__buttons">
          <button type="button" className="pm-swipe__btn pm-swipe__btn--skip" aria-label="Weiter, nicht merken" onClick={() => decide(false)}>
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
          <button type="button" className="pm-swipe__btn pm-swipe__btn--like" aria-label="Merken" onClick={() => decide(true)}>
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.1 4.3 2.4.7-1.3 2.2-2.4 4.3-2.4 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" /></svg>
          </button>
        </div>
        <p className="pm-sr" aria-live="polite">{announce}</p>
        {weights}
      </>
    );
  }

  return (
    <>
      <motion.h1 variants={ENTER.rise} className="pm-result__title">
        {kept.length ? <>Deine <span>Matches.</span></> : <>Deine <span>Top {matches.length}.</span></>}
      </motion.h1>
      {!kept.length && <p className="pm__hint m-0">Du hast niemanden gemerkt. Hier sind trotzdem alle {matches.length}.</p>}
      <ol className="pm-matches" aria-label={kept.length ? 'Deine gemerkten Matches' : `Deine ${matches.length} besten Matches`}>
        {shown.map(match => {
          const rank = matches.indexOf(match);
          return (
            <motion.li key={match.slug} variants={ENTER.rise} className="pm-matches__item">
              <Link
                to={profileUrl(match.slug)}
                className="pm-match"
                style={cardStyle(match, rank)}
                aria-label={`Platz ${rank + 1}: ${match.name}, ${match.party}, ${match.pct} Prozent Übereinstimmung. Zum Profil`}
              >
                <MatchCardContent match={match} portraits={portraits} failed={failed} onPhotoError={onPhotoError} />
              </Link>
              <Link to={`${profileUrl(match.slug)}/quiz`} className="pm-match__quiz">
                Quiz: {genitive(firstName({ name: match.name, academicTitle: null }))} Wörter erraten
                <span aria-hidden="true">→</span>
              </Link>
            </motion.li>
          );
        })}
      </ol>
      <div className="pm__actions">
        <button type="button" className="mp-btn mp-btn--pink mp-btn--lg" onClick={onRestart}>Nochmal matchen</button>
        <button type="button" className="mp-btn mp-btn--ghost mp-btn--lg" onClick={share}>Ergebnis teilen</button>
        <p className="pm__note" role="status">{note}</p>
      </div>
      {weights}
    </>
  );
}
