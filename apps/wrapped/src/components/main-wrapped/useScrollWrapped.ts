import { useState, useMemo, useEffect } from 'react';
import { SLIDES, type SlideType } from './constants';
import {
  getWrappedProgress,
  setWrappedProgress,
} from '@/lib/wrapped-storage';
import { useOptionalEdition } from '@/edition/EditionProvider';
import { editionSurface } from '@/edition/surface';

/**
 * Simplified scroll state hook - quiz state moved to quizStore.
 *
 * This hook now only manages:
 * - currentSection (which slide is visible)
 * - savedSection (where "Fortsetzen" on the cover leads; the story itself always opens on the cover)
 * - Section persistence to localStorage
 *
 * Quiz state (answers, correctCount) is in quizStore with selective subscriptions.
 */
export interface ScrollWrappedState {
  // Current slide
  currentSection: SlideType;

  // Saved position of an earlier visit, null without one
  savedSection: SlideType | null;

  // Actions
  setCurrentSection: (section: SlideType) => void;
}

export function normalizeSection(
  section: string | null | undefined,
  activeSlides: readonly SlideType[],
): SlideType {
  if (section && activeSlides.includes(section as SlideType)) return section as SlideType;
  return activeSlides[0] ?? 'intro';
}

function getSavedSection(
  surface: ReturnType<typeof editionSurface>,
  activeSlides: readonly SlideType[],
): SlideType | null {
  const section = normalizeSection(getWrappedProgress(surface, activeSlides)?.currentSection, activeSlides);
  return section === 'intro' ? null : section;
}

export function useScrollWrapped(activeSlides: readonly SlideType[] = SLIDES): ScrollWrappedState {
  const edition = useOptionalEdition();
  const surface = useMemo(
    () => editionSurface(edition),
    [edition],
  );
  const savedSection = useMemo(
    () => getSavedSection(surface, activeSlides),
    [activeSlides, surface],
  );
  const [currentSection, setCurrentSection] = useState<SlideType>(activeSlides[0] ?? 'intro');

  const normalizedCurrentSection = normalizeSection(currentSection, activeSlides);

  // An edition update can remove a story group. Repair both the visible section
  // and persisted progress before a renderer can be asked for a missing slide.
  useEffect(() => {
    if (currentSection !== normalizedCurrentSection) {
      const frame = requestAnimationFrame(() => setCurrentSection(normalizedCurrentSection));
      return () => cancelAnimationFrame(frame);
    }
  }, [currentSection, normalizedCurrentSection]);

  // Persist section to localStorage on changes
  useEffect(() => {
    // Don't persist intro (fresh state)
    if (normalizedCurrentSection === 'intro') {
      return;
    }

    // Keep answers until an explicit restart, including when revisiting the finale.
    // Only persist currentSection - quiz state is in quizStore
    setWrappedProgress({ currentSection: normalizedCurrentSection }, surface);
  }, [normalizedCurrentSection, surface]);

  return {
    currentSection: normalizedCurrentSection,
    savedSection,
    setCurrentSection,
  };
}

export { SLIDES, type SlideType };
