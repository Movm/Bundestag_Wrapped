/**
 * When the native cover shows, when `story.start` goes out, and when the cover goes away.
 * A pure reducer: time comes only from `now`, so a wipe that ran out while the app sat in
 * the background is caught up by the next event (`appActive`) instead of a stopped JS timer.
 */
import { COVER_TIMING } from './coverMath';

/** After `story.start`, the web confirms by reporting `visible: false`; without it the cover goes anyway. */
export const CONFIRM_TIMEOUT = 3000;
// If the web still reports its cover as visible at that point, `story.start` was lost: it is resent once,
// and when that goes unanswered too the cover comes back (never "no cover, web still on its blank intro").
/** Without any web message (no cover in the web: error page, offline, deep link), the cover goes after this. */
export const NO_WEB_TIMEOUT = 12_000;
/** Once "Los geht's" was pressed and `story.start` is still unsent, the pink screen waits this long for the web. */
export const NO_WEB_TIMEOUT_AFTER_PRESS = 30_000;

export type CoverPhase =
  | { name: 'showing' }
  /** The wipe runs, from the press at `since`. */
  | { name: 'exiting'; since: number }
  /** The screen is pink. `since` is the moment `story.start` went out (or the wipe ended, while waiting for the web). */
  | { name: 'handingOver'; since: number; storyStartSent: boolean; resent: boolean }
  | { name: 'hidden' };

export interface CoverState {
  phase: CoverPhase;
  /** The web shows its cover slide, so `story.start` lands. */
  webReady: boolean;
  /** Any `web.cover` arrived; switches off the 12 s (30 s after a press) fallback. */
  webSeen: boolean;
  /** The web's last report: its cover slide is (still) on screen. */
  webVisible: boolean;
  year: number | null;
  muted: boolean;
  /** The web has saved progress: offer "Fortsetzen" and "Neu beginnen" instead of "Los geht’s". */
  resume: boolean;
  /** The last press was "Neu beginnen"; travels with `story.start`. */
  restart: boolean;
  /** Fixed at creation (the OS setting). */
  reducedMotion: boolean;
  /** Time of the first event; the 12 s fallback counts from here. */
  startedAt: number | null;
  /**
   * The no-web fallback hid the cover before the web ever reported. The first late message must not
   * bring the cover back (hide, then reappear and re-assemble, is the jarring flicker); it only lets
   * the web leave its intro.
   */
  gaveUp: boolean;
}

export type CoverEvent =
  | { type: 'web.cover'; visible: boolean; year: number | null; muted?: boolean; resume?: boolean }
  | { type: 'press'; restart?: boolean }
  | { type: 'tick' }
  | { type: 'appActive' };

export type CoverEffect = 'playStartSound' | 'haptic' | 'sendStoryStart' | 'fadeOut' | 'startAssembly';

export function initialCoverState({ reducedMotion }: { reducedMotion: boolean }): CoverState {
  return { phase: { name: 'showing' }, webReady: false, webSeen: false, webVisible: false, year: null, muted: false, resume: false, restart: false, reducedMotion, startedAt: null, gaveUp: false };
}

type Result = { state: CoverState; effects: CoverEffect[] };

const hide = (state: CoverState, effects: CoverEffect[]): Result =>
  ({ state: { ...state, phase: { name: 'hidden' }, webReady: false }, effects: [...effects, 'fadeOut'] });

/** The wipe is done (or skipped): send `story.start` now if the web can take it, else wait for it. */
function handOver(state: CoverState, now: number, effects: CoverEffect[]): Result {
  const sent = state.webReady;
  return {
    state: { ...state, phase: { name: 'handingOver', since: now, storyStartSent: sent, resent: false } },
    effects: sent ? [...effects, 'sendStoryStart'] : effects,
  };
}

/** Applies what time alone decides. Runs before every event, so `tick` and `appActive` are the same. */
function advance(state: CoverState, now: number): Result {
  let result: Result = { state, effects: [] };
  const { phase } = result.state;
  if (phase.name === 'exiting' && now - phase.since >= COVER_TIMING.exitDone) result = handOver(result.state, now, []);
  const after = result.state.phase;
  if (after.name === 'handingOver' && after.storyStartSent && now - after.since >= CONFIRM_TIMEOUT) {
    // The web never left its cover slide: `story.start` got lost. Never hide over that.
    if (result.state.webVisible && !after.resent) {
      return { state: { ...result.state, phase: { ...after, since: now, resent: true } }, effects: [...result.effects, 'sendStoryStart'] };
    }
    if (result.state.webVisible) {
      return { state: { ...result.state, phase: { name: 'showing' } }, effects: [...result.effects, 'startAssembly'] };
    }
    return hide(result.state, result.effects);
  }
  const pressWaiting = after.name === 'exiting' || (after.name === 'handingOver' && !after.storyStartSent);
  const noWebTimeout = pressWaiting ? NO_WEB_TIMEOUT_AFTER_PRESS : NO_WEB_TIMEOUT;
  if (after.name !== 'hidden' && !result.state.webSeen && now - (result.state.startedAt ?? now) >= noWebTimeout) {
    const hidden = hide(result.state, result.effects);
    return { ...hidden, state: { ...hidden.state, gaveUp: true } };
  }
  return result;
}

function onWebCover(state: CoverState, event: Extract<CoverEvent, { type: 'web.cover' }>, now: number, effects: CoverEffect[]): Result {
  const next: CoverState = { ...state, webSeen: true, webVisible: event.visible, year: event.year, muted: event.muted ?? false, resume: event.resume ?? false, gaveUp: false };
  const { phase } = state;
  if (state.gaveUp && phase.name === 'hidden') {
    // The web finally woke up after the fallback: stay hidden, just let it start its story.
    return event.visible ? { state: { ...next, webReady: true }, effects: [...effects, 'sendStoryStart'] } : { state: next, effects };
  }
  if (!event.visible) {
    // Showing: the web has no cover (or left it) → go without a wipe. Exiting: same.
    // Handing over: this is the confirmation (or the web never had a cover) → go.
    return phase.name === 'hidden' ? { state: next, effects } : hide(next, effects);
  }
  if (phase.name === 'hidden') {
    return { state: { ...next, phase: { name: 'showing' }, webReady: true }, effects: [...effects, 'startAssembly'] };
  }
  const ready = { ...next, webReady: true };
  if (phase.name === 'handingOver' && !phase.storyStartSent) return handOver(ready, now, effects);
  return { state: ready, effects };
}

function onPress(current: CoverState, restart: boolean, now: number, effects: CoverEffect[]): Result {
  if (current.phase.name !== 'showing') return { state: current, effects };
  const state = { ...current, restart };
  const feedback: CoverEffect[] = state.muted ? ['haptic'] : ['playStartSound', 'haptic'];
  if (state.reducedMotion) return handOver(state, now, [...effects, ...feedback]);
  return { state: { ...state, phase: { name: 'exiting', since: now } }, effects: [...effects, ...feedback] };
}

export function reduce(state: CoverState, event: CoverEvent, now: number): Result {
  const started = state.startedAt === null ? { ...state, startedAt: now } : state;
  const { state: current, effects } = advance(started, now);
  switch (event.type) {
    case 'web.cover':
      return onWebCover(current, event, now, effects);
    case 'press':
      return onPress(current, event.restart ?? false, now, effects);
    case 'tick':
    case 'appActive':
      return { state: current, effects };
  }
}
