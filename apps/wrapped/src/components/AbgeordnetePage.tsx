import { useEffect, useState, useMemo, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { SEO } from '@/components/seo/SEO';
import { PAGE_META } from '@/components/seo/constants';
import { type SpeakerSummary } from '@/data/speaker-wrapped';
import { useSpeakerIndex } from '@/hooks/useDataQueries';
import { useDebounce } from '@/hooks/useSearchState';
import { getPartyTone } from '@/lib/party-colors';
import { placeSeats } from '@/lib/seat-plan';
import { useOptionalEdition } from '@/edition/EditionProvider';
import { editionPath, editionSurface } from '@/edition/surface';
import { appHas } from '@/edition/registry';
import { assetUrl } from '@/lib/site';
import { EAGLE_SRC } from '@/cover/shell';
import { SPACE_MARKUP, createSpace } from '@/cover/space';
import { AbgeordneteSkeleton } from './skeletons/PageSkeletons';
import './abgeordnete.css';

const MAX_RESULTS = 6;
const number = new Intl.NumberFormat('de-DE');

/** AfD MPs are treated separately in Wrapped: findable by name, but without a page of their own. */
const hasOwnPage = (speaker: SpeakerSummary) => speaker.party !== 'AfD';

/** Lower case without umlauts, so "Baer" finds "Bär". */
function fold(text: string): string {
  return text.toLocaleLowerCase('de-DE').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
}

function seatTone(party: string): string {
  return party === 'AfD' ? 'var(--surface-track)' : getPartyTone(party, 'dark');
}

function speechCount(count: number): string {
  return `${number.format(count)} ${count === 1 ? 'Rede' : 'Reden'}`;
}

export function AbgeordnetePage() {
  const surface = editionSurface(useOptionalEdition());
  const navigate = useNavigate();
  const searchUrl = `${editionPath(surface, 'suche')}?tab=speakers`;
  const { data: speakerIndex, isLoading: loading, error } = useSpeakerIndex();
  const [searchQuery, setSearchQuery] = useState('');
  const resultsRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);

  const debouncedQuery = useDebounce(searchQuery, 200);
  const query = fold(debouncedQuery.trim());

  const seats = useMemo(() => placeSeats(speakerIndex?.speakers ?? []), [speakerIndex]);

  const matches = useMemo((): SpeakerSummary[] => {
    if (!speakerIndex || !query) return [];
    const startsWith = (s: SpeakerSummary) => fold(s.name).split(/\s+/).some(word => word.startsWith(query));
    return speakerIndex.speakers
      .filter((s) => fold(s.name).includes(query))
      .sort((a, b) => Number(startsWith(b)) - Number(startsWith(a)) || a.name.localeCompare(b.name, 'de'));
  }, [speakerIndex, query]);

  // The cover's space background; flyers and shooting stars keep clear of the hemicycle and the title.
  const ready = Boolean(speakerIndex);
  useEffect(() => {
    const bg = bgRef.current, stage = stageRef.current, title = titleRef.current;
    if (!bg || !stage || !title) return;
    const space = createSpace(bg, pad => {
      const b = bg.getBoundingClientRect(), s = stage.getBoundingClientRect(), t = title.getBoundingClientRect();
      const ccx = s.left - b.left + s.width / 2, ccy = s.top - b.top + s.height * 0.96, radius = s.width * 0.52 + pad;
      const tl = t.left - b.left - 30, tr = t.right - b.left + 30, tt = t.top - b.top - 30, tb = t.bottom - b.top + 30;
      return (x, y) => Math.hypot(x - ccx, y - ccy) < radius || (x > tl && x < tr && y > tt && y < tb);
    });
    space.start();
    return () => space.destroy();
  }, [ready]);

  const matched = useMemo(() => new Set(matches.map(s => s.slug)), [matches]);
  const shown = matches.slice(0, MAX_RESULTS);
  const showResults = query.length > 0;

  // Once results open, scroll just far enough that the whole list is in view.
  const resultsBoxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showResults) return;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    resultsBoxRef.current?.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
  }, [showResults]);

  const hrefFor = (speaker: SpeakerSummary) => {
    const profile = `abgeordnete/${speaker.slug}`;
    return editionPath(surface, appHas(editionPath(surface, profile)) ? profile : `${profile}/quiz`);
  };

  const resultLinks = () => [...(resultsRef.current?.querySelectorAll<HTMLAnchorElement>('a') ?? [])];

  const onInputKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      const first = resultLinks()[0];
      if (first) { event.preventDefault(); first.focus(); }
    } else if (event.key === 'Enter') {
      const first = shown.find(hasOwnPage);
      if (first) { event.preventDefault(); void navigate(hrefFor(first)); }
    } else if (event.key === 'Escape') {
      setSearchQuery('');
    }
  };

  const onResultKey = (event: KeyboardEvent<HTMLAnchorElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Escape') return;
    event.preventDefault();
    if (event.key === 'Escape') { inputRef.current?.focus(); return; }
    const links = resultLinks();
    const index = links.indexOf(document.activeElement as HTMLAnchorElement);
    const next = index + (event.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) inputRef.current?.focus();
    else links[Math.min(next, links.length - 1)]?.focus();
  };

  if (loading) {
    return <AbgeordneteSkeleton />;
  }

  if (error || !speakerIndex) {
    return (
      <div data-surface="ink" className="min-h-screen flex items-center justify-center px-6 pt-14">
        <div className="text-center">
          <p className="ds-display ds-display--sm">Fehler beim Laden</p>
          <p className="text-on-muted text-sm mt-2">{error?.message}</p>
        </div>
      </div>
    );
  }

  const total = speakerIndex.speakers.length;

  return (
    <>
      <SEO
        title={PAGE_META.speakers.title}
        description={PAGE_META.speakers.description}
        canonicalUrl={editionPath(surface, 'abgeordnete')}
      />
      <div data-surface="ink" className="ab-page">
        <div ref={bgRef} className="cv-bg" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SPACE_MARKUP }} />
        <section className="ab-main">
          <div ref={stageRef} className="ab-stage" aria-hidden="true" data-searching={showResults || undefined}>
            {seats.map(({ person, x, y, color }) => (
              <span
                key={person.slug}
                className="ab-seat"
                data-hit={matched.has(person.slug) || undefined}
                style={{ left: `${x}%`, top: `${y}%`, '--seat': color } as CSSProperties}
              />
            ))}
            <img className="cv-eagle ab-eagle" src={assetUrl(EAGLE_SRC)} alt="" width={506} height={316} decoding="async" />
          </div>

          <div ref={titleRef} className="ab-title">
            <span className="ds-eyebrow ds-eyebrow--contrast">
              {showResults ? `${number.format(matches.length)} ${matches.length === 1 ? 'Treffer' : 'Treffer im Rund'}` : `${number.format(total)} Abgeordnete`}
            </span>
            <h1 className="cv-h1">
              <span>Finde dein</span> <span className="cv-pink">Wrapped</span>
              {surface.year && <span className="cv-year">{surface.year}</span>}
            </h1>
            <div className="ab-search">
              <label htmlFor="abgeordnete-suche" className="sr-only">Abgeordnete suchen</label>
              <div className="ab-field">
                <svg className="ab-field__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-4-4" />
                </svg>
                <input
                  ref={inputRef}
                  id="abgeordnete-suche"
                  type="search"
                  placeholder="Name eingeben, z. B. Bär"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={onInputKey}
                  aria-controls="abgeordnete-treffer"
                  aria-describedby="abgeordnete-status"
                  autoComplete="off"
                  enterKeyHint="go"
                />
                {searchQuery && (
                  <button type="button" className="ab-field__clear" onClick={() => { setSearchQuery(''); inputRef.current?.focus(); }} aria-label="Suche löschen">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" aria-hidden="true">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                )}
              </div>

              <p id="abgeordnete-status" role="status" className="sr-only">
                {showResults ? `${matches.length} Abgeordnete gefunden` : ''}
              </p>

              {showResults && (
                <div ref={resultsBoxRef} className="ab-results" data-surface="card">
                  {shown.length > 0 ? (
                    <ul id="abgeordnete-treffer" ref={resultsRef} aria-label="Treffer">
                      {shown.map((speaker) => {
                        const row = (
                          <>
                            <span className="ab-result__dot" style={{ background: seatTone(speaker.party) }} aria-hidden="true" />
                            <span className="ab-result__text">
                              <span className="ab-result__name">{speaker.name}</span>
                              <span className="ab-result__meta">
                                {speaker.party} · {hasOwnPage(speaker) ? speechCount(speaker.speeches) : 'kein eigenes Profil'}
                              </span>
                            </span>
                          </>
                        );
                        return (
                          <li key={speaker.slug}>
                            {hasOwnPage(speaker) ? (
                              <Link to={hrefFor(speaker)} className="ab-result" onKeyDown={onResultKey}>
                                {row}
                                <svg className="ab-result__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <path d="M5 12h14M13 6l6 6-6 6" />
                                </svg>
                              </Link>
                            ) : (
                              <div className="ab-result">{row}</div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="ab-empty">Niemand gefunden. Versuch es mit dem Nachnamen.</p>
                  )}
                  {matches.length > MAX_RESULTS && (
                    <p className="ab-more">+ {number.format(matches.length - MAX_RESULTS)} weitere im Rund markiert</p>
                  )}
                </div>
              )}
            </div>

            {appHas(searchUrl) && (
              <Link to={searchUrl} className="ab-all text-on-accent">
                Alle Abgeordneten durchsuchen →
              </Link>
            )}
          </div>
        </section>

        <footer className="relative p-4">
          <div className="flex justify-center gap-4 text-xs text-on-muted">
            <Link to={editionPath(surface)} className="hover:text-on transition-colors">
              ← Zurück
            </Link>
            <span aria-hidden="true">|</span>
            <a
              href="https://www.moritz-waechter.de/impressum"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-on transition-colors"
            >
              Impressum
            </a>
            <span aria-hidden="true">|</span>
            <Link to="/datenschutz" className="hover:text-on transition-colors">
              Datenschutz
            </Link>
          </div>
        </footer>
      </div>
    </>
  );
}
