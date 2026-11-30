import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';

/**
 * Promo films: a story card plays a few panels by itself, then an end screen
 * with one button takes the same place. Used by the MP Wrapped and Perfect
 * Match promos at the end of the story and inside every MP's own Wrapped.
 */

const RISE = { initial: { opacity: 0, y: 22 }, animate: { opacity: 1, y: 0 } };

export function Arrow() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** A phone-sized story card: progress bars on top, one panel visible at a time. */
export function StoryCard({ step, durations, panels }: { step: number; durations: readonly number[]; panels: ReactNode[] }) {
  return (
    <div className="ds-story" aria-hidden="true">
      <div className="ds-story__bars">
        {durations.map((ms, index) => (
          <span key={index} data-state={index < step ? 'done' : index === step ? 'active' : undefined} style={{ '--ms': `${ms}ms` } as CSSProperties} />
        ))}
      </div>
      {panels.map((panel, index) => (
        <div key={index} className="ds-story__slot" data-on={(index === Math.min(step, panels.length - 1)) || undefined}>{panel}</div>
      ))}
    </div>
  );
}

/** The end screen: a headline, one sentence and the way onward. */
export function PromoEnd({ instant, title, lead, to, cta }: { instant: boolean; title: ReactNode; lead: string; to: string; cta: string }) {
  const rise = (delay: number) => ({ ...(instant ? {} : RISE), transition: { duration: 0.5, delay } });
  return (
    <div className="ds-promo__b">
      <motion.h2 className="ds-display ds-display--lg" {...rise(0.3)}>{title}</motion.h2>
      <motion.p className="ds-promo__lead" {...rise(0.5)}>{lead}</motion.p>
      <motion.div {...rise(0.7)}>
        <Link to={to} className="ds-promo__cta">{cta}<Arrow /></Link>
      </motion.div>
    </div>
  );
}
