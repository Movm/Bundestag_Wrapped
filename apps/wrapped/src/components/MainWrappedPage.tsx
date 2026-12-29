import { useQuery } from '@tanstack/react-query';
import { startTransition, useRef, useCallback, useMemo, useState, useEffect } from 'react';
import { useDebugRender } from '@/hooks/useDebugRender';
import { useWrappedData } from '@/hooks/useDataQueries';
import { WrappedToolbar } from '@/components/ui/WrappedToolbar';
import { Footer } from '@/components/ui/Footer';
import { SkipLink } from '@/components/ui/SkipLink';
import { SEO } from '@/components/seo/SEO';
import { SITE_CONFIG } from '@/components/seo/constants';
import { themeMusic, getThemeForSlide } from '@/lib/theme-music';
import { whenTrulyIdle } from '@/lib/when-idle';
import { LoadErrorPage } from '@/components/LoadErrorPage';
import { dismissBootCover } from '@/cover/shell';
import { clearWrappedProgress } from '@/lib/wrapped-storage';
import { useOptionalEdition } from '@/edition/EditionProvider';
import { editionSurface } from '@/edition/surface';
import { registryQuery } from '@/edition/registryQuery';
import { COVER_START_SURFACE } from '@/design-system/surfaces';
import { buildConfiguredEditionQuizModel } from '@/domain/edition-quiz';
import { quizScope, useQuizStore } from '@/stores/quizStore';
import {
  ScrollContainer,
  SlideSection,
  useScrollWrapped,
  useSlideTransitionSound,
  SlideRenderer,
  SLIDES,
  SHAREABLE_SLIDES,
  useSlideShareData,
  buildActiveSlidePlan,
  getQuizSlides,
  type ScrollContainerRef,
  type SlideType,
} from './main-wrapped';
import { slideIndexFromHash } from './main-wrapped/slide-navigation';
import { SlideShareFAB } from './slides/shared';

interface MainWrappedPageProps {
  isMenuOpen: boolean;
  onMenuToggle: () => void;
  onRestart: () => void;
}

export function MainWrappedPage({ isMenuOpen, onMenuToggle, onRestart }: MainWrappedPageProps) {
  const edition = useOptionalEdition();
  const surface = editionSurface(edition);
  // The current edition lives at the front door (`/`); /<id> is its duplicate until the next edition takes over.
  const registry = useQuery(registryQuery);
  const canonicalPath = registry.data?.currentEdition === surface.editionId ? '/' : surface.canonicalPath;
  // React Query fetches data and syncs to wrappedStore
  // Slides use store selectors directly, not data prop
  const { isLoading: loading, error, data } = useWrappedData();
  const scrollContainerRef = useRef<ScrollContainerRef>(null);
  const scrollElementRef = useRef<HTMLDivElement>(null);
  const quizConfiguration = edition?.content?.quiz;
  const hasMatch = Boolean(edition?.manifest?.assets.match);
  const quizModel = useMemo(() => (data ? buildConfiguredEditionQuizModel(data, quizConfiguration) : {}), [data, quizConfiguration]);
  const activeSlides = useMemo(
    () => data ? buildActiveSlidePlan(quizModel, data.moinSpeakers, quizConfiguration, Boolean(data.yearOverYear), hasMatch) : SLIDES,
    [data, quizModel, quizConfiguration, hasMatch],
  );
  const activeQuizSlides = useMemo(() => getQuizSlides(activeSlides), [activeSlides]);

  // Simplified: quiz state is in quizStore, not passed as props
  const { currentSection, savedSection, setCurrentSection } = useScrollWrapped(activeSlides);

  const quizAnswers = useQuizStore(state => state.answersByScope[quizScope(surface)]);
  const resetQuiz = useQuizStore((state) => state.reset);

  // Play subtle whoosh sound on slide transitions
  useSlideTransitionSound(currentSection);

  // Track if intro slide has been started (for scroll lock)
  // The story always opens on the cover, which offers to continue saved progress.
  // Only a #slideId link of a reader who has started before skips it.
  const [introStarted, setIntroStarted] = useState(
    () => savedSection !== null && slideIndexFromHash(window.location.hash, activeSlides) > 0
  );
  const resumeSection = introStarted ? null : savedSection;

  // Switch the theme music with the section. The first track is started by
  // "Los geht’s" itself (IntroSlide → themeMusic.startPrimed), inside the click,
  // because browsers only allow audio to start inside a user activation.
  useEffect(() => {
    if (!introStarted) return;
    themeMusic.playTheme(getThemeForSlide(currentSection, surface.editionId));
  }, [currentSection, introStarted, surface.editionId]);

  // Fetch the next slide's track in an idle moment, so a section change only
  // crossfades. Uses the real slide plan, so every edition's music.json works.
  const nextThemeSlide = activeSlides[activeSlides.findIndex(id => id === currentSection) + 1];
  useEffect(() => {
    if (!introStarted || !nextThemeSlide) return;
    return whenTrulyIdle(() => themeMusic.preload(getThemeForSlide(nextThemeSlide, surface.editionId)));
  }, [introStarted, nextThemeSlide, surface.editionId]);

  // Prime the first theme while the reader is still on the cover, so pressing
  // "Los geht’s" only starts playback, and does so inside the click.
  const firstThemeSlide = activeSlides[1];
  useEffect(() => {
    if (introStarted || !firstThemeSlide) return;
    const first = getThemeForSlide(firstThemeSlide, surface.editionId);
    return themeMusic.prime(resumeSection ? getThemeForSlide(resumeSection, surface.editionId) : first, first);
  }, [introStarted, firstThemeSlide, resumeSection, surface.editionId]);

  // Clean up theme music when leaving the page to free memory
  useEffect(() => {
    return () => {
      themeMusic.cleanup();
    };
  }, []);

  // "Los geht’s": rendering the started story is a big update. Run it as a
  // transition (time-sliced, so the click frame stays short) and scroll only
  // after it has committed — before that, the cover is still forward-blocked.
  // A reader who comes back to the cover is already started: just move on.
  // "Fortsetzen" cuts to the saved slide instead, "Neu beginnen" drops the progress first.
  const pendingStart = useRef<{ resumeAt: SlideType | null } | null>(null);
  const startedRef = useRef(introStarted);
  useEffect(() => { startedRef.current = introStarted; }, [introStarted]);
  const handleStart = useCallback((restart: boolean) => {
    if (startedRef.current) {
      requestAnimationFrame(() => scrollContainerRef.current?.scrollToNextSlide('intro', true, COVER_START_SURFACE));
      return;
    }
    if (restart) {
      clearWrappedProgress(surface);
      resetQuiz(surface);
    }
    const resumeAt = restart ? null : resumeSection;
    pendingStart.current = { resumeAt };
    startTransition(() => {
      setIntroStarted(true);
      // Together with the start, so the music goes straight to the saved slide's track.
      if (resumeAt) setCurrentSection(resumeAt);
    });
  }, [surface, resetQuiz, resumeSection, setCurrentSection]);
  useEffect(() => {
    const pending = pendingStart.current;
    if (!introStarted || !pending) return;
    pendingStart.current = null;
    const frame = requestAnimationFrame(() => {
      if (pending.resumeAt) scrollContainerRef.current?.scrollToSlide(pending.resumeAt, COVER_START_SURFACE);
      else scrollContainerRef.current?.scrollToNextSlide('intro', true, COVER_START_SURFACE);
    });
    return () => cancelAnimationFrame(frame);
  }, [introStarted]);

  // Remount the journey after clearing progress; avoid unload/scroll persistence races.
  const handleRestart = useCallback(() => {
    clearWrappedProgress(surface);
    resetQuiz(surface);
    onRestart();
  }, [resetQuiz, surface, onRestart]);

  // Stable section change handler
  const handleSectionChange = useCallback((id: string) => {
    setCurrentSection(id as SlideType);
  }, [setCurrentSection]);

  // Debug: Track re-renders and prop changes
  useDebugRender('MainWrappedPage', {
    currentSection,
    introStarted,
    dataLoaded: !!data,
    handleStart,
  });

  // Share data from store (only subscribes when on shareable slide)
  const isShareable = SHAREABLE_SLIDES.has(currentSection);
  const shareData = useSlideShareData(isShareable ? currentSection : 'intro');

  // A failed load must not stay hidden behind the boot cover.
  useEffect(() => { if (error) { console.error(error); dismissBootCover(); } }, [error]);
  // A #slideId link lands on a later slide: the cover slide stays hidden (its
  // effects do not run), so the boot cover would never be adopted. Drop it instead.
  useEffect(() => {
    if (data && currentSection !== 'intro') dismissBootCover();
  }, [data, currentSection]);

  if (loading) {
    return null;
  }

  if (error || !data) {
    return <LoadErrorPage error={error} onRetry={edition?.retry} />;
  }


  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_CONFIG.siteName,
    url: SITE_CONFIG.siteUrl,
    description: SITE_CONFIG.defaultDescription,
    inLanguage: 'de-DE',
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE_CONFIG.siteUrl}/suche?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  return (
    <>
      <SEO canonicalUrl={canonicalPath} structuredData={{ ...websiteSchema, name: surface.title, url: `${SITE_CONFIG.siteUrl}${canonicalPath}` }} />
      <SkipLink />
      <WrappedToolbar isMenuOpen={isMenuOpen} onMenuToggle={onMenuToggle} />

      <main id="main-content" tabIndex={-1} className="relative z-10">
        <ScrollContainer
          ref={scrollContainerRef}
          scrollElementRef={scrollElementRef}
          onSectionChange={handleSectionChange}
        >
          {activeSlides.map((slideId, index) => (
            <SlideSection key={slideId} id={slideId} className={slideId === 'intro' ? 'story-section--cover' : undefined} forwardBlocked={(slideId === 'intro' && !introStarted) || (slideId.startsWith('quiz-') && !(slideId in (quizAnswers ?? {})))} active={Math.abs(index - activeSlides.findIndex(id => id === currentSection)) <= 1}>
              <SlideRenderer
                slide={slideId}
                onStart={handleStart}
                resumable={slideId === 'intro' && resumeSection !== null}
                onRestart={handleRestart}
                quizModel={quizModel}
                quizSlides={activeQuizSlides}
              />
              {slideId === 'finale' && <Footer />}
            </SlideSection>
          ))}
        </ScrollContainer>

        {/* Single FAB instance - only show on shareable slides */}
        {isShareable && shareData && <SlideShareFAB slideData={shareData} />}

      </main>
    </>
  );
}
