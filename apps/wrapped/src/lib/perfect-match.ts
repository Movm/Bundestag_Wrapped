import type { MatchAnimal, MatchAsset } from '@/generated/wrapped-contract-v1';
import { TOPIC_BY_ID } from '@/shared/constants/topics';

/**
 * Perfect Match: scores every MP in the edition's `match.json` against the
 * user's answers. Pure and synchronous: ~600 MPs × ~30 operations, well under
 * a millisecond, so it runs on the "Match finden" tap without a worker.
 *
 * The score is a weighted sum of four parts, each in 0..1:
 * - party (35 %): the rank the user gave the MP's party (1 → 1, 2 → .55, 3 → .25, 4 → 0)
 * - topics (30 %): how much the MP talks about the user's three topics, each
 *   relative to the MP's own strongest topic, weighted .5 / .3 / .2 by slot
 * - words (25 %): mean over the picked words of log2(ratio) / 3, clamped,
 *   so "8× as often as the Bundestag" is a full hit and "as often" is none
 * - animal (10 %): the MP has the spirit animal the user picked
 * The percentage shown is that sum × 100, so 100 % means a perfect answer set.
 */

export type { MatchAnimal, MatchMp, MatchWord } from '@/generated/wrapped-contract-v1';
/** `match.json`: topic scores × 100 and smoothed word ratios × 10, column-aligned with `topics` / `words`. */
export type MatchData = MatchAsset;

export interface MatchAnswers {
  /** Party names, most preferred first. */
  order: string[];
  /** Topic ids, slot 1 first. */
  topics: string[];
  words: string[];
  /** Id of the spirit animal the user picked. */
  animal: string | null;
}

export interface MatchResult {
  slug: string;
  name: string;
  party: string;
  animal: MatchAnimal | null;
  pct: number;
  reasons: string[];
}

const PARTY_POINTS = [1, 0.55, 0.25, 0];
const SLOT_WEIGHTS = [0.5, 0.3, 0.2];
const WEIGHTS = { party: 0.35, topics: 0.3, words: 0.25, animal: 0.1 };
/** A topic counts as "theirs" in the reasons from half the MP's top topic on. */
const TOPIC_REASON_SHARE = 0.5;
const WORD_REASON_RATIO = 1.5;

/** Animals to pick from: the most common ones. */
export const ANIMAL_CHOICES = 8;

export function topicName(id: string): string {
  return TOPIC_BY_ID[id]?.name ?? id;
}

export function formatTimes(ratio: number): string {
  return `${ratio.toLocaleString('de-DE', { maximumFractionDigits: 1 })}×`;
}

const LIST = new Intl.ListFormat('de', { type: 'conjunction' });
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function wordPoints(ratio: number): number {
  return ratio > 0 ? clamp01(Math.log2(ratio) / 3) : 0;
}

export function scoreMatches(data: MatchData, answers: MatchAnswers, limit = 10): MatchResult[] {
  const topicIndex = answers.topics.map(id => data.topics.indexOf(id));
  const wordIndex = answers.words.map(word => data.words.findIndex(item => item.word === word)).filter(index => index >= 0);

  const scored = data.mps.map(mp => {
    const party = data.parties[mp.party];
    const rank = answers.order.indexOf(party);
    const partyScore = rank >= 0 ? PARTY_POINTS[rank] ?? 0 : 0;

    const top = Math.max(...mp.topics, 1);
    const shares = topicIndex.map(index => (index >= 0 ? mp.topics[index] / top : 0));
    const topicScore = shares.reduce((sum, share, slot) => sum + share * (SLOT_WEIGHTS[slot] ?? 0), 0);

    const ratios = wordIndex.map(index => mp.words[index] / 10);
    const wordScore = ratios.length ? ratios.reduce((sum, ratio) => sum + wordPoints(ratio), 0) / ratios.length : 0;

    const animal = mp.animal >= 0 ? data.animals[mp.animal] ?? null : null;
    const animalScore = animal && animal.id === answers.animal ? 1 : 0;

    const total = WEIGHTS.party * partyScore + WEIGHTS.topics * topicScore + WEIGHTS.words * wordScore + WEIGHTS.animal * animalScore;
    return { mp, party, rank, shares, ratios, animal, animalScore, total };
  });

  scored.sort((a, b) => b.total - a.total || a.mp.name.localeCompare(b.mp.name, 'de'));

  return scored.slice(0, limit).map(item => {
    const reasons: string[] = [];
    reasons.push(item.rank === 0 ? `${item.party} ist deine Nr. 1` : `${item.party} auf deinem Platz ${item.rank + 1}`);
    const sharedTopics = answers.topics.filter((_, slot) => item.shares[slot] >= TOPIC_REASON_SHARE).map(topicName);
    if (sharedTopics.length) reasons.push(`Spricht viel über ${LIST.format(sharedTopics)}`);
    const best = item.ratios.reduce((bestIndex, ratio, index) => (ratio > (item.ratios[bestIndex] ?? 0) ? index : bestIndex), 0);
    const bestRatio = item.ratios[best];
    if (bestRatio !== undefined && bestRatio >= WORD_REASON_RATIO) {
      reasons.push(`Sagt „${data.words[wordIndex[best]].word}“ ${formatTimes(bestRatio)} so oft wie der Bundestag`);
    }
    if (item.animalScore && item.animal) reasons.push(`Teilt dein Spirit Animal: ${item.animal.name}`);
    return {
      slug: item.mp.slug,
      name: item.mp.name,
      party: item.party,
      animal: item.animal,
      pct: Math.round(item.total * 100),
      reasons,
    };
  });
}

/** What an MP would answer: their group first, their three strongest topics, the three match words they say most, their own spirit animal. */
export function mpAnswers(data: MatchData, mp: MatchData['mps'][number]): MatchAnswers {
  const own = data.parties[mp.party];
  const strongest = (values: number[]) => values.map((value, index) => [value, index]).filter(([value]) => value > 0).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, index]) => index);
  return {
    order: [own, ...data.parties.filter(party => party !== own)],
    topics: strongest(mp.topics).map(index => data.topics[index]),
    words: strongest(mp.words).map(index => data.words[index].word),
    animal: mp.animal >= 0 ? data.animals[mp.animal]?.id ?? null : null,
  };
}

export interface MpPerfectMatch {
  /** Names of the MP's own strongest topics. */
  topics: string[];
  match: Pick<MatchResult, 'slug' | 'name' | 'party' | 'pct'>;
  /** Why the two fit, said about the match (works in any voice). */
  reasons: string[];
}

const capitalize = (word: string) => word.charAt(0).toLocaleUpperCase('de-DE') + word.slice(1);

/** An MP's own Perfect Match among everyone else, scored with their own answers. */
export function mpPerfectMatch(data: MatchData, slug: string): MpPerfectMatch | null {
  const mp = data.mps.find(entry => entry.slug === slug);
  if (!mp) return null;
  const answers = mpAnswers(data, mp);
  const best = scoreMatches(data, answers, 2).find(result => result.slug !== slug);
  const other = best && data.mps.find(entry => entry.slug === best.slug);
  if (!best || !other) return null;

  const reasons: string[] = [];
  const top = Math.max(...other.topics, 1);
  const shared = answers.topics.filter(id => other.topics[data.topics.indexOf(id)] / top >= TOPIC_REASON_SHARE).map(topicName);
  if (shared.length) reasons.push(`Spricht viel über ${LIST.format(shared)}`);
  const words = answers.words.map(word => ({ word, ratio: other.words[data.words.findIndex(item => item.word === word)] / 10 }));
  const word = words.reduce<(typeof words)[number] | null>((winner, item) => (item.ratio > (winner?.ratio ?? 0) ? item : winner), null);
  if (word && word.ratio >= WORD_REASON_RATIO) reasons.push(`Sagt „${capitalize(word.word)}“ ${formatTimes(word.ratio)} so oft`);
  const animal = other.animal >= 0 ? data.animals[other.animal] : null;
  if (animal && animal.id === answers.animal) reasons.push(`Gleiches Spirit Animal ${animal.emoji}`);

  return {
    topics: answers.topics.map(topicName),
    match: { slug: best.slug, name: best.name, party: best.party, pct: best.pct },
    reasons,
  };
}
