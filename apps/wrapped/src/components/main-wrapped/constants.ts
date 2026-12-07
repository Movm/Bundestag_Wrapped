/**
 * Main Wrapped slide configuration
 *
 * Slide naming convention:
 * - quiz-*   : Interactive quiz questions
 * - info-*   : Educational context (between quiz and reveal)
 * - reveal-* : Reveals answer/stats after quiz
 * - chart-*  : Bar chart comparisons
 * - fun-*    : Fun/lighthearted content
 */

export const SLIDES = [
  'intro',

  // Disclaimer (experimental project notice)
  'info-disclaimer',

  // Ask for sound before the first question
  'intro-sound',

  // Year-over-year movements
  'quiz-topic-riser',
  'reveal-topic-riser-context',
  'info-topic-riser',
  'reveal-topic-risers',
  'quiz-word-riser',
  'info-word-riser',
  'reveal-word-risers',

  // Topics (first section - what does the Bundestag talk about?)
  'intro-topics',
  'quiz-topics',
  'info-topics',
  'reveal-topics',
  'info-party-topics',
  'reveal-party-topics',

  // Vocabulary
  'intro-vocabulary',
  'quiz-signature',
  'reveal-signature',
  'reveal-signature-movements',

  // Speech Volume
  'intro-speeches',
  'quiz-speeches',
  'info-speeches',
  'chart-speeches',

  // Drama
  'intro-drama',
  'quiz-drama',
  'info-drama',
  'reveal-drama',

  // Discriminatory Language
  'intro-discriminatory',
  'quiz-discriminatory',
  'info-discriminatory',
  'reveal-discriminatory',

  // Common Words
  'intro-common-words',
  'quiz-common-words',
  'reveal-common-words',

  // Youth language
  'intro-youth-language',
  'quiz-youth-language',
  'info-youth-word',
  // Innen- oder Außenkanzler, from the edition's chancellor section
  'intro-chancellor',
  'quiz-chancellor',
  'reveal-chancellor',
  'reveal-chancellor-focus',
  'reveal-chancellor-topics',
  // Moment of the year (e.g. Timmy der Wal), from the edition's mentions
  'intro-mention',
  'quiz-mention',
  'info-mention',
  // The GTA 6 release, from the edition's mentions
  'intro-gta',
  'quiz-gta',
  'info-gta',
  // Gen Z MPs against older MPs
  'intro-genz',
  'quiz-genz',
  'info-genz',
  // Männer gegen Frauen, from the edition's gender check
  'intro-gender-check',
  'quiz-gender-word',
  'reveal-gender-word',
  'reveal-gender-words',
  'quiz-gender-topic',
  'reveal-gender-topics',

  // Moin
  'intro-moin',
  'quiz-moin',
  'info-moin',
  'reveal-moin',

  // Tone Analysis
  'intro-tone',
  'quiz-tone',
  'info-tone',
  'reveal-tone',

  // Gender
  'quiz-gender',
  'info-gender',
  'reveal-gender',

  // Share
  'share',

  // Finale: Perfect Match (editions with match data), "Das war …", then the thanks and credits
  'match',
  'outro',
  'finale',
] as const;

/** Custom edition questions are rendered as regular `quiz-*` slides. */
export type SlideType = (typeof SLIDES)[number] | `quiz-${string}`;

// Slides that auto-scroll to next after a delay (section intros and info slides)
export const AUTO_SCROLL_SLIDES = new Set<SlideType>([
  'info-disclaimer',
  'intro-sound',
  'info-topic-riser',
  'info-word-riser',
  'intro-topics',
  'info-topics',
  'info-party-topics',
  'intro-vocabulary',
  'intro-speeches',
  'intro-drama',
  'intro-discriminatory',
  'intro-common-words',
  'intro-youth-language',
  'intro-mention',
  'intro-gta',
  'intro-chancellor',
  'intro-genz',
  'intro-gender-check',
  'intro-moin',
  'intro-tone',
  // Info slides also auto-scroll
  'info-speeches',
  'info-drama',
  'info-discriminatory',
  'info-moin',
  'info-tone',
  'info-gender',
]);

export const AUTO_SCROLL_DELAY = 4000; // 4 seconds

// Slides that have shareable sharepic images
export const SHAREABLE_SLIDES = new Set<SlideType>([
  'reveal-signature',       // Vocabulary
  'chart-speeches',         // Speeches
  'reveal-drama',           // Drama
  'reveal-discriminatory',  // Discriminatory Language
  'reveal-common-words',    // Common Words
  'reveal-moin',            // Moin
  'reveal-tone',            // Tone Analysis
  'reveal-gender',          // Gender
]);
