import { memo } from 'react';
import { useDebugRender } from '@/hooks/useDebugRender';
import { buildConfiguredEditionQuizModel, signatureQuizParty, type EditionQuizModel } from '@/domain/edition-quiz';
import { INFO_SLIDES } from '@/data/info-slides';
import { buildTopicRiserContext } from '@/domain/topic-riser-context';
import { currentJugendwort, youthWordStory } from '@/domain/youth-words';
import { signatureShiftStory } from '@/domain/signature-shifts';
import { TOPIC_BY_ID } from '@/shared/constants/topics';
import { findMention, GTA_MENTION_ID, WHALE_MENTION_ID } from '@/domain/mentions';
import { times } from '@/lib/german-count';
import { SLIDES, type SlideType } from './constants';
import { getQuizSlides } from './slide-plan';
import {
  IntroSlide,
  QuizSlide,
  VocabularySlide,
  SpeechesSlide,
  DramaSlide,
  TopicsSlide,
  PartyTopicsSlide,
  CommonWordsSlide,
  MoinSlide,
  ToneAnalysisSlide,
  DiscriminatorySlide,
  GenderSlide,
  ShareSlide,
  EndSlide,
  OutroSlide,
  MatchSlide,
  RankingMovementSlide,
  TopicRiserContextSlide,
  SignatureShiftSlide,
  SoundHintSlide,
  MentionIntroSlide,
  MentionInfoSlide,
  PalmSunset,
  GenerationIntroSlide,
  GenerationInfoSlide,
  YouthIntroSlide,
  ChancellorIntroSlide,
  ChancellorSplitSlide,
  ChancellorTopicsSlide,
  ChancellorFocusSlide,
  GenderCheckIntroSlide,
  GenderWordSlide,
  GenderWordsSlide,
  GenderTopicsSlide,
} from '@/components/slides';
import { SlideInfo } from '@/components/slides/shared';
import type { SlideData } from '@/lib/slide-sharepics';
import { useQuizAnswer, useAnswerQuiz } from '@/stores/quizStore';
import { useOptionalEdition } from '@/edition/EditionProvider';
import { editionSurface } from '@/edition/surface';
import {
  useParties,
  useDrama,
  useTopicAnalysis,
  useToneAnalysis,
  useHotTopics,
  useMoinSpeakers,
  useGenderAnalysis,
  useFullWrappedData,
} from '@/stores/wrappedStore';

/**
 * Hook to get share data for the current slide.
 * Uses Zustand store so only re-renders when relevant data changes.
 */
// eslint-disable-next-line react-refresh/only-export-components -- colocated store selector, not a component export
export function useSlideShareData(slide: SlideType): SlideData | null {
  const data = useFullWrappedData();
  if (!data) return null;

  switch (slide) {
    case 'reveal-signature':
      return { type: 'vocabulary', data: { parties: data.parties } };
    case 'chart-speeches':
      return {
        type: 'speeches',
        data: {
          parties: data.parties.map(p => ({
            party: p.party,
            speeches: p.speeches,
            wortbeitraege: p.wortbeitraege,
          })),
        },
      };
    case 'reveal-drama':
      return { type: 'drama', drama: data.drama };
    case 'reveal-common-words':
      return { type: 'commonWords', data: { topics: data.hotTopics } };
    case 'reveal-moin':
      return { type: 'moin', speakers: data.moinSpeakers ?? [] };
    case 'reveal-tone':
      return data.toneAnalysis?.partyProfiles
        ? { type: 'toneAnalysis', data: { partyProfiles: data.toneAnalysis.partyProfiles } }
        : null;
    case 'reveal-gender':
      return data.genderAnalysis
        ? { type: 'gender', genderAnalysis: data.genderAnalysis }
        : null;
    default:
      return null;
  }
}

/**
 * SlideRenderer - renders the appropriate slide component.
 *
 * Data is fetched via Zustand store selectors, not props.
 * Each slide subscribes only to the data it needs, preventing cascade re-renders.
 *
 * Quiz state also uses quizStore for the same reason.
 */
interface SlideRendererProps {
  slide: SlideType;
  onComplete?: () => void;
  /** A start button on the cover; `restart` drops saved progress. */
  onStart?: (restart: boolean) => void;
  /** Saved progress exists, the cover offers to continue it. */
  resumable?: boolean;
  onRestart?: () => void;
  quizModel?: EditionQuizModel;
  quizSlides?: readonly `quiz-${string}`[];
}
const noop = () => {};

function getQuizNumber(slideId: string, quizSlides: readonly `quiz-${string}`[]): number {
  const index = quizSlides.indexOf(slideId as `quiz-${string}`);
  return index >= 0 ? index + 1 : 0;
}

// ============================================================================
// Wrapper components - each subscribes to only the data it needs
// ============================================================================

function TopicsSlideWrapper({ phase }: { phase: 'intro' | 'result' }) {
  const topicAnalysis = useTopicAnalysis();
  if (!topicAnalysis) return null;
  return <TopicsSlide topicAnalysis={topicAnalysis} phase={phase} />;
}

function PartyTopicsSlideWrapper() {
  const topicAnalysis = useTopicAnalysis();
  if (!topicAnalysis) return null;
  return <PartyTopicsSlide topicAnalysis={topicAnalysis} />;
}

function VocabularySlideWrapper({ phase }: { phase: 'intro' | 'result' }) {
  const parties = useParties();
  const data = useFullWrappedData();
  const quizConfiguration = useOptionalEdition()?.content?.quiz;
  if (!parties) return null;
  const quizParty = data ? signatureQuizParty(data, quizConfiguration)?.party : undefined;
  return <VocabularySlide parties={parties} signatureParty={quizParty} phase={phase} />;
}

/** Info slides: static text from INFO_SLIDES. */
function InfoSlideWrapper({ slide }: { slide: string }) {
  return <SlideInfo {...INFO_SLIDES[slide]} slideId={slide} />;
}

function SpeechesSlideWrapper({ phase }: { phase: 'intro' | 'result' }) {
  const parties = useParties();
  if (!parties) return null;
  return <SpeechesSlide parties={parties} phase={phase} />;
}

function DramaSlideWrapper({ phase }: { phase: 'intro' | 'result' }) {
  const drama = useDrama();
  if (!drama) return null;
  return <DramaSlide drama={drama} phase={phase} />;
}

function DiscriminatorySlideWrapper({ phase }: { phase: 'intro' | 'result' }) {
  const toneAnalysis = useToneAnalysis();
  return <DiscriminatorySlide toneAnalysis={toneAnalysis} phase={phase} />;
}

function CommonWordsSlideWrapper({ phase }: { phase: 'intro' | 'result' }) {
  const hotTopics = useHotTopics();
  if (!hotTopics) return null;
  return <CommonWordsSlide topics={hotTopics} phase={phase} />;
}

function MoinSlideWrapper({
  phase,
  onQuizAnswer,
  onComplete,
}: {
  phase: 'intro' | 'quiz' | 'result';
  onQuizAnswer?: (isCorrect: boolean) => void;
  onComplete?: () => void;
}) {
  const moinSpeakers = useMoinSpeakers();
  return (
    <MoinSlide
      moinSpeakers={moinSpeakers ?? []}
      phase={phase}
      onQuizAnswer={onQuizAnswer}
      onComplete={onComplete}
    />
  );
}

function ToneSlideWrapper({ phase }: { phase: 'intro' | 'result' }) {
  const toneAnalysis = useToneAnalysis();
  if (!toneAnalysis) return null;
  return <ToneAnalysisSlide toneAnalysis={toneAnalysis} phase={phase} />;
}

function GenderSlideWrapper() {
  const genderAnalysis = useGenderAnalysis();
  if (!genderAnalysis) return null;
  return <GenderSlide genderAnalysis={genderAnalysis} phase="result" />;
}

function RankingMovementSlideWrapper({ kind }: { kind: 'topics' | 'words' }) {
  const data = useFullWrappedData();
  if (!data?.yearOverYear) return null;
  return <RankingMovementSlide analysis={data.yearOverYear} kind={kind} />;
}

function TopicRiserContextSlideWrapper() {
  const data = useFullWrappedData();
  const context = data?.yearOverYear ? buildTopicRiserContext(data.yearOverYear, data.topicAnalysis) : null;
  if (!data?.yearOverYear || !context) return null;
  return <TopicRiserContextSlide context={context} />;
}

/** What stands out in the typical words compared with the baseline edition. */
/** Bridge from the rising topic to the ranking: names the top topic, asks about the rest. */
function TopicRankingBridgeSlideWrapper() {
  const analysis = useFullWrappedData()?.yearOverYear;
  const top = analysis?.topics.find(topic => topic.currentRank === 1);
  if (!analysis || !top) return null;
  return (
    <SlideInfo
      eyebrow={null}
      title={`${TOPIC_BY_ID[top.label]?.name ?? top.label} war das Top-Thema dieses Jahr.`}
      body={`Was waren die anderen Themen, und wie haben sie sich im Vergleich zu ${analysis.baseline.editionId} verändert?`}
      slideId="info-topic-riser"
    />
  );
}

function SignatureShiftStorySlideWrapper() {
  const baseline = useFullWrappedData()?.yearOverYear?.baseline.editionId;
  const story = baseline && signatureShiftStory(baseline);
  if (!story) return null;
  return <SignatureShiftSlide story={story} />;
}

/** The story behind the current Jugendwort, where the edition tells one. */
function YouthWordStorySlideWrapper() {
  const jugendwort = currentJugendwort(useFullWrappedData()?.yearOverYear?.youthLanguage);
  const story = jugendwort && youthWordStory(jugendwort.word);
  if (!story) return null;
  return <MentionInfoSlide mention={story} />;
}

function MentionSlideWrapper({ part }: { part: 'intro' | 'info' }) {
  const data = useFullWrappedData();
  const mention = findMention(data?.mentions, WHALE_MENTION_ID);
  if (!mention) return null;
  return part === 'intro' ? <MentionIntroSlide mention={mention} /> : <MentionInfoSlide mention={mention} />;
}

/** The GTA 6 release: opener with palms and the story behind it. */
function GtaSlideWrapper({ part }: { part: 'intro' | 'info' }) {
  const data = useFullWrappedData();
  const mention = findMention(data?.mentions, GTA_MENTION_ID);
  if (!mention) return null;
  if (part === 'intro') return <MentionIntroSlide mention={mention} art={<PalmSunset />} countSentence={count => `Im Plenum fiel der Name ${times(count)}.`} />;
  return <MentionInfoSlide mention={mention} />;
}

function GenerationSlideWrapper({ part }: { part: 'intro' | 'info' }) {
  const generations = useFullWrappedData()?.generations;
  if (!generations) return null;
  return part === 'intro'
    ? <GenerationIntroSlide generations={generations} />
    : <GenerationInfoSlide generations={generations} />;
}

function GenderCheckSlideWrapper({ part }: { part: 'intro' | 'word' | 'words' | 'topics' }) {
  const check = useFullWrappedData()?.genderCheck;
  if (!check) return null;
  switch (part) {
    case 'intro': return <GenderCheckIntroSlide />;
    case 'word': return <GenderWordSlide check={check} />;
    case 'words': return <GenderWordsSlide check={check} />;
    case 'topics': return <GenderTopicsSlide check={check} />;
  }
}

function ChancellorSlideWrapper({ part }: { part: 'intro' | 'split' | 'focus' | 'topics' }) {
  const chancellor = useFullWrappedData()?.chancellor;
  if (!chancellor) return null;
  switch (part) {
    case 'intro': return <ChancellorIntroSlide chancellor={chancellor} />;
    case 'split': return <ChancellorSplitSlide chancellor={chancellor} />;
    case 'focus': return <ChancellorFocusSlide chancellor={chancellor} />;
    case 'topics': return <ChancellorTopicsSlide chancellor={chancellor} />;
  }
}

// ============================================================================
// Main SlideRenderer
// ============================================================================

export const SlideRenderer = memo(function SlideRenderer({
  slide,
  onComplete = noop,
  onStart,
  resumable,
  onRestart,
  quizModel,
  quizSlides,
}: SlideRendererProps) {
  const edition = useOptionalEdition();
  const surface = editionSurface(edition);
  // Quiz state from store
  const quizAnswer = useQuizAnswer(surface, slide);
  const answerQuiz = useAnswerQuiz(surface);
  const data = useFullWrappedData();
  const quizzes = quizModel ?? (data ? buildConfiguredEditionQuizModel(data, edition?.content?.quiz) : {});
  // The web route supplies its active plan. The optional fallback only preserves
  // compatibility for the unused legacy mobile wrapper while it is decommissioned.
  const activeQuizSlides = quizSlides ?? getQuizSlides(SLIDES);
  const quizNumber = getQuizNumber(slide, activeQuizSlides);

  // Handle quiz answer by updating store
  const handleQuizAnswer = (isCorrect: boolean) => {
    answerQuiz(slide, isCorrect);
  };

  // Debug: Verify memo is working correctly
  useDebugRender('SlideRenderer', { slide });

  const renderSlideContent = () => {
    // Edition-defined questions use the existing QuizSlide interaction. This is
    // deliberately checked before the static story switch so a configured
    // replacement for quiz-moin does not retain its data-derived interaction.
    if (quizzes[slide] && (slide === 'quiz-moin' || !(SLIDES as readonly string[]).includes(slide))) {
      const question = quizzes[slide];
      return <QuizSlide question={question} questionNumber={quizNumber} totalQuestions={activeQuizSlides.length} storedAnswer={quizAnswer} onAnswer={handleQuizAnswer} onComplete={onComplete} slideId={slide} />;
    }
    switch (slide) {
    case 'intro':
      return <IntroSlide onStart={onStart} resumable={resumable} />;

    case 'intro-sound':
      return <SoundHintSlide />;

    // Topics: intro -> result (first section)
    case 'intro-topics':
      return <TopicsSlideWrapper phase="intro" />;

    case 'reveal-topics':
      return <TopicsSlideWrapper phase="result" />;

    case 'reveal-party-topics':
      return <PartyTopicsSlideWrapper />;

    // Vocabulary: intro -> quiz -> result
    case 'intro-vocabulary':
      return <VocabularySlideWrapper phase="intro" />;

    case 'reveal-signature':
      return <VocabularySlideWrapper phase="result" />;

    // Speeches: intro -> result
    case 'intro-speeches':
      return <SpeechesSlideWrapper phase="intro" />;

    case 'chart-speeches':
      return <SpeechesSlideWrapper phase="result" />;

    // Drama: intro -> result
    case 'intro-drama':
      return <DramaSlideWrapper phase="intro" />;

    // Discriminatory Language: intro -> quiz -> info -> result
    case 'intro-discriminatory':
      return <DiscriminatorySlideWrapper phase="intro" />;

    // Common Words: intro -> result
    case 'intro-common-words':
      return <CommonWordsSlideWrapper phase="intro" />;

    // Moin: intro -> quiz -> result
    case 'intro-moin':
      return <MoinSlideWrapper phase="intro" />;

    case 'quiz-moin':
      return (
        <MoinSlideWrapper
          phase="quiz"
          onQuizAnswer={handleQuizAnswer}
          onComplete={onComplete}
        />
      );

    case 'reveal-moin':
      return <MoinSlideWrapper phase="result" />;

    // Tone: intro -> result
    case 'intro-tone':
      return <ToneSlideWrapper phase="intro" />;

    // Every active quiz is derived from the loaded edition data.
    case 'quiz-topics':
    case 'quiz-topic-riser':
    case 'quiz-word-riser':
    case 'quiz-youth-language':
    case 'quiz-signature':
    case 'quiz-speeches':
    case 'quiz-drama':
    case 'quiz-discriminatory':
    case 'quiz-common-words':
    case 'quiz-tone':
    case 'quiz-gender':
    case 'quiz-mention':
    case 'quiz-gta':
    case 'quiz-chancellor':
    case 'quiz-gender-word':
    case 'quiz-gender-topic':
    case 'quiz-genz': {
      const question = quizzes[slide];
      if (!question) return null;
      return (
        <QuizSlide
          question={question}
          questionNumber={quizNumber}
          totalQuestions={activeQuizSlides.length}
          storedAnswer={quizAnswer}
          onAnswer={handleQuizAnswer}
          onComplete={onComplete}
          slideId={slide}
        />
      );
    }

    // Info slides - educational context (no data needed, uses INFO_SLIDES constant)
    case 'info-disclaimer':
    case 'info-word-riser':
    case 'info-topics':
    case 'info-party-topics':
    case 'info-speeches':
    case 'info-drama':
    case 'info-discriminatory':
    case 'info-moin':
    case 'info-tone':
    case 'info-gender':
      return <InfoSlideWrapper slide={slide} />;

    case 'reveal-topic-riser-context':
      return <TopicRiserContextSlideWrapper />;

    case 'reveal-topic-risers':
      return <RankingMovementSlideWrapper kind="topics" />;

    case 'reveal-word-risers':
      return <RankingMovementSlideWrapper kind="words" />;

    case 'info-topic-riser':
      return <TopicRankingBridgeSlideWrapper />;

    case 'reveal-signature-movements':
      return <SignatureShiftStorySlideWrapper />;




    case 'intro-youth-language':
      return <YouthIntroSlide />;

    case 'info-youth-word':
      return <YouthWordStorySlideWrapper />;

    case 'intro-mention':
      return <MentionSlideWrapper part="intro" />;

    case 'info-mention':
      return <MentionSlideWrapper part="info" />;

    case 'intro-gta':
      return <GtaSlideWrapper part="intro" />;

    case 'info-gta':
      return <GtaSlideWrapper part="info" />;

    case 'intro-chancellor':
      return <ChancellorSlideWrapper part="intro" />;

    case 'reveal-chancellor':
      return <ChancellorSlideWrapper part="split" />;

    case 'reveal-chancellor-focus':
      return <ChancellorSlideWrapper part="focus" />;

    case 'reveal-chancellor-topics':
      return <ChancellorSlideWrapper part="topics" />;

    case 'intro-gender-check':
      return <GenderCheckSlideWrapper part="intro" />;

    case 'reveal-gender-word':
      return <GenderCheckSlideWrapper part="word" />;

    case 'reveal-gender-words':
      return <GenderCheckSlideWrapper part="words" />;

    case 'reveal-gender-topics':
      return <GenderCheckSlideWrapper part="topics" />;

    case 'intro-genz':
      return <GenerationSlideWrapper part="intro" />;

    case 'info-genz':
      return <GenerationSlideWrapper part="info" />;


    case 'reveal-drama':
      return <DramaSlideWrapper phase="result" />;

    case 'reveal-discriminatory':
      return <DiscriminatorySlideWrapper phase="result" />;

    case 'reveal-common-words':
      return <CommonWordsSlideWrapper phase="result" />;

    case 'reveal-tone':
      return <ToneSlideWrapper phase="result" />;

    case 'reveal-gender':
      return <GenderSlideWrapper />;

    case 'share':
      return <ShareSlide totalQuestions={activeQuizSlides.length} quizSlideIds={activeQuizSlides} />;

    case 'outro':
      return <OutroSlide />;


    case 'match':
      return <MatchSlide />;

    case 'finale':
      return <EndSlide onRestart={onRestart} />;

    default:
      return null;
    }
  };

  return renderSlideContent();
});
