import type { YearOverYearAnalysis } from '@/generated/wrapped-contract-v1';
import { getPartyTone } from '@/lib/party-colors';
import { TOPIC_BY_ID } from '@/shared/constants/topics';
import type { TopicRiserContext } from '@/domain/topic-riser-context';
import type { SignatureShiftStory } from '@/domain/signature-shifts';
import { Enter, Slide } from '@/design-system/components/Slide';
import { Display, Lead, Mark } from '@/design-system/components/Type';
import { Block, ChipCloud, RankCard, type BlockTone } from '@/design-system/components/Data';

type RankingKind = 'topics' | 'words';

const RANK_TONES = ['white', 'violet', 'pink', 'card'] as const;

/** "Die Top-Themen" (top four with their previous place) / "Diese Wörter sind aufgestiegen" (biggest risers): stair-stepped rank cards. */
export function RankingMovementSlide({ analysis, kind }: { analysis: YearOverYearAnalysis; kind: RankingKind }) {
  const isTopics = kind === 'topics';
  const items = isTopics
    ? analysis.topics.filter(item => item.currentRank !== null).sort((a, b) => (a.currentRank ?? 0) - (b.currentRank ?? 0)).slice(0, 4)
    : analysis.words.filter(item => item.previousRank !== null && item.rankChange > 0).slice(0, 4);
  return (
    <Slide shapes="corner">
      <div className="flex flex-col items-start gap-4">
        <Display size="xl" face="wide">
          {isTopics ? <>Die <Mark>Top-Themen.</Mark></> : <>Diese Wörter sind <Mark>aufgestiegen.</Mark></>}
        </Display>
      </div>
      <ol className="flex flex-col gap-3" aria-label={isTopics ? 'Top-Themen mit Platz im Vorjahr' : 'Aufgestiegene Wörter'}>
        {items.map((item, index) => (
          <li key={item.label}>
            <RankCard
              rank={item.currentRank ?? index + 1}
              label={isTopics ? topicName(item.label) : item.label}
              previousRank={item.previousRank ?? undefined}
              tone={RANK_TONES[index % RANK_TONES.length]}
              step={index}
            />
          </li>
        ))}
      </ol>
    </Slide>
  );
}

/** Display name; "Europa/Außen" may break after the slash instead of inside a word. */
function topicName(id: string): string {
  return (TOPIC_BY_ID[id]?.name ?? id).replace('/', '/\u200B');
}

const timesAverage = (ratio: number) => `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(ratio)}-facher Bundestagsdurchschnitt`;

/** "Wo steckt Wirtschaft drin?": the words behind the topic and the MPs who talk about it most. */
export function TopicRiserContextSlide({ context }: { context: TopicRiserContext }) {
  const { riser, words, speakers } = context;
  const name = topicName(riser.label);
  return (
    <Slide shapes="corner">
      <div className="flex flex-col items-start gap-3">
        <Display size="xl">{riser.label === 'wirtschaft' && riser.currentRank === 1
          ? <>It’s the <Mark>Economy</Mark>.</>
          : <>{riser.currentRank === 1 ? <><Mark>{name}</Mark> liegt vorn.</> : <><Mark>{name}</Mark> ist aufgestiegen.</>} Was steckt dahinter?</>}</Display>
        <Lead>Diese Wörter zählen zum Thema:</Lead>
      </div>
      <div className="ds-topic-context">
      {words.length > 0 && <ChipCloud words={words} label={`Häufigste Wörter zum Thema ${name}`} />}
      {speakers.length > 0 && (
        <div className="flex min-w-0 flex-col gap-3">
          <Enter as="p" className="m-0 text-base font-semibold">Bei diesen Abgeordneten ist der Anteil am höchsten:</Enter>
          <ol className="ds-topic-speakers" aria-label={`Abgeordnete, die im Verhältnis am meisten über ${name} sprechen`}>
            {speakers.map((item, index) => (
              <li key={`${item.name}-${item.party}`}>
                <RankCard
                  rank={index + 1}
                  label={item.name}
                  detail={<><span style={{ color: getPartyTone(item.party, 'light') }}>{item.party}</span> · {timesAverage(item.vsAverage)}</>}
                  tone="white"
                  step={index === 0 ? 0 : 1}
                />
              </li>
            ))}
          </ol>
        </div>
      )}
      </div>
    </Slide>
  );
}


const SHIFT_TONES: readonly BlockTone[] = ['pink', 'white', 'violet'];

/** The story behind the signature-word movements: a title and one coloured card per shift. */
export function SignatureShiftSlide({ story }: { story: SignatureShiftStory }) {
  return (
    <Slide shapes={false}>
      <Display size="lg" className="ds-shift-title">{story.title}</Display>
      <ul className="ds-shift-cards">
        {story.shifts.map((shift, index) => (
          <li key={shift.keyword}>
            <Block tone={SHIFT_TONES[index % SHIFT_TONES.length]} enter="rise" className="ds-shift-card">
              <h3 className="ds-shift-card__keyword">
                {shift.keyword}{' '}
                <Mark><span aria-hidden="true">{shift.trend === 'up' ? '↑' : '↓'}</span></Mark>
                <span className="sr-only">{shift.trend === 'up' ? '(steigt)' : '(fällt)'}</span>
              </h3>
              <p className="ds-shift-card__text">{shift.text}</p>
            </Block>
          </li>
        ))}
      </ul>
    </Slide>
  );
}
