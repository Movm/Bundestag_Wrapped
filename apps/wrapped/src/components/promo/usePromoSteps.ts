import { useContext, useEffect, useState, type CSSProperties } from 'react';
import { useReducedMotion } from 'motion/react';
import { StoryContext } from '@/components/main-wrapped/StoryContext';
import { useSlideEffectsActive } from '@/components/main-wrapped/SlideEffectsContext';

/** The big word on a panel shrinks with its length, so it always fits on one line. */
export const fit = (word: string) => ({ '--chars': word.length } as CSSProperties);

/**
 * Steps through the panels once the slide is on screen; `done` is the end screen.
 * Reduced motion and reading mode skip straight to it, and so does a story
 * without content once its data has settled.
 */
export function usePromoSteps(durations: readonly number[], playable: boolean, settled: boolean) {
  const effects = useSlideEffectsActive();
  const { readingMode } = useContext(StoryContext);
  const instant = Boolean(useReducedMotion()) || readingMode;
  const [step, setStep] = useState(0);
  const done = (settled && !playable) || (playable && (instant || step >= durations.length));

  useEffect(() => {
    if (!playable || instant || !effects || step >= durations.length) return;
    const timer = setTimeout(() => setStep(current => current + 1), durations[step]);
    return () => clearTimeout(timer);
  }, [playable, instant, effects, step, durations]);

  return { step, done, instant };
}

