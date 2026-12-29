import { useRef, useEffect, useCallback, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { useSpeakerData } from '@/hooks/useDataQueries';
import { SpeakerSEO } from '@/components/seo/SpeakerSEO';
import { ScrollContainer, type ScrollContainerRef } from '@/components/main-wrapped/ScrollContainer';
import { SlideSection } from '@/components/main-wrapped/SlideSection';
import { slideIndexFromHash } from '@/components/main-wrapped/slide-navigation';
import { playSound } from '@/lib/sounds';
import {
  SPEAKER_SLIDES,
  type SpeakerSlideType,
} from './speaker-wrapped/constants';
import { useSpeakerScrollWrapped } from './speaker-wrapped/useSpeakerScrollWrapped';
import {
  useSpeakerQuizStore, useSpeakerQuizCorrect,
} from '@/stores/speakerQuizStore';
import { SpeakerSlideRenderer } from './speaker-wrapped/SpeakerSlideRenderer';
import { useOptionalEdition } from '@/edition/EditionProvider';
import { editionSurface } from '@/edition/surface';
import { SpeakerStorySkeleton } from './skeletons/PageSkeletons';

export function SpeakerWrappedPage() {
  const surface = editionSurface(useOptionalEdition());
  const { slug = '' } = useParams<{ slug: string }>();
  const { data, isLoading: loading, error } = useSpeakerData(slug);
  const scrollContainerRef = useRef<ScrollContainerRef>(null);
  const scrollElementRef = useRef<HTMLDivElement>(null);

  // Scroll state with persistence
  const { currentSection, savedSection, setCurrentSection, handleRestart: clearSpeakerProgress } = useSpeakerScrollWrapped(slug);

  // Always opens on the cover; only a #slideId link of a reader who has started before skips it.
  const [introStarted, setIntroStarted] = useState(() => savedSection !== null && slideIndexFromHash(window.location.hash, SPEAKER_SLIDES) > 0);
  const quizAnswer = useSpeakerQuizCorrect(surface, slug);
  const isQuizAnswered = quizAnswer !== null;
  const [restartCount, setRestartCount] = useState(0);
  const answerQuiz = useSpeakerQuizStore((state) => state.answerQuiz);

  // The Perfect Match slide needs the edition's match data.
  const hasMatch = Boolean(useOptionalEdition()?.manifest?.assets.match);
  const slides = useMemo<readonly SpeakerSlideType[]>(() => (hasMatch ? SPEAKER_SLIDES : SPEAKER_SLIDES.filter(slide => slide !== 'speaker-match')), [hasMatch]);
  const resumeSection = !introStarted && savedSection && slides.includes(savedSection) ? savedSection : null;
  const sectionIndex = slides.indexOf(currentSection);

  // Play sound on section change
  const prevSectionRef = useRef(currentSection);
  useEffect(() => {
    if (prevSectionRef.current !== currentSection) {
      playSound('whoosh');
      prevSectionRef.current = currentSection;
    }
  }, [currentSection]);

  // Handle intro start (unlock scroll)
  const handleIntroStart = useCallback((restart: boolean) => {
    if (restart) clearSpeakerProgress();
    setIntroStarted(true);
    requestAnimationFrame(() => {
      if (resumeSection && !restart) scrollContainerRef.current?.scrollToSlide(resumeSection);
      else scrollContainerRef.current?.scrollToNextSlide('speaker-intro');
    });
  }, [resumeSection, clearSpeakerProgress]);

  // Handle quiz answer (store in Zustand, like main wrapped)
  const handleQuizAnswer = useCallback((isCorrect: boolean) => {
    answerQuiz(surface, slug, isCorrect);
  }, [surface, slug, answerQuiz]);

  const handleQuizComplete = useCallback(() => {}, []);

  // Handle restart
  const handleRestart = useCallback(() => {
    setRestartCount(count => count + 1);
    setIntroStarted(false);
    clearSpeakerProgress();
    setCurrentSection('speaker-intro');
    scrollContainerRef.current?.scrollToSlide('speaker-intro');
  }, [clearSpeakerProgress, setCurrentSection]);

  // Handle section change from scroll
  const handleSectionChange = useCallback((sectionId: string) => {
    setCurrentSection(sectionId as SpeakerSlideType);
  }, [setCurrentSection]);

  if (loading) {
    return (
      <div data-surface="ink" className="speaker-story">
        <div className="story-shell grid place-items-center px-6">
          <SpeakerStorySkeleton />
        </div>
      </div>
    );
  }

  if (error || !data) {
    const notFound = error?.message?.includes('not found');
    return (
      <div data-surface="ink" className="speaker-story">
        <div className="story-shell grid place-items-center px-6">
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="ds-display ds-display--lg">{notFound ? 'Abgeordnete/r nicht gefunden' : 'Fehler beim Laden'}</p>
            {!notFound && error?.message && <p className="ds-note">{error.message}</p>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <SpeakerSEO speaker={data} />

      <div data-surface="ink" className="speaker-story">
        {/* Scroll container with slides */}
        <ScrollContainer
          ref={scrollContainerRef}
          scrollElementRef={scrollElementRef}
          onSectionChange={handleSectionChange}
        >
          {slides.map((slideId, index) => (
            <SlideSection key={slideId} id={slideId} forwardBlocked={(slideId === 'speaker-intro' && !introStarted) || (slideId === 'speaker-quiz' && !!data.signatureQuiz && !isQuizAnswered)} active={Math.abs(index - sectionIndex) <= 1}>
              <SpeakerSlideRenderer
                key={restartCount}
                quizAnswer={quizAnswer}
                slide={slideId}
                speaker={data}
                onStart={handleIntroStart}
                resumable={slideId === 'speaker-intro' && resumeSection !== null}
                onQuizAnswer={handleQuizAnswer}
                onQuizComplete={handleQuizComplete}
                onRestart={handleRestart}
              />
            </SlideSection>
          ))}
        </ScrollContainer>
      </div>
    </>
  );
}
