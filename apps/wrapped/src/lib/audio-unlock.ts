/**
 * The one place that knows when the browser lets this page make sound.
 *
 * Browsers only allow audio to start inside a user activation (a pointer or
 * key press). Safari goes further and grants that per media element: an
 * element that was never played inside an activation stays blocked. Effects
 * (`sounds.ts`) and music (`theme-music.ts`) both hook in here instead of
 * keeping their own listeners, so every part of the app unlocks on the same
 * press.
 */

type Listener = () => void;

/**
 * Events that can carry a user activation, so `play()`/`resume()` are allowed
 * inside them. Which one does depends on the input: a mouse activates on
 * pointerdown, a finger only on pointerup/touchend, a key on keydown.
 */
const ACTIVATION_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;

const listeners = new Set<Listener>();
let armed = false;

type ActivationState = { userActivation?: { hasBeenActive: boolean; isActive: boolean } };

function notify() {
  // A finger that starts a scroll fires pointerdown but never activates (and
  // ends in pointercancel, not pointerup). Calling listeners there would spend
  // their one try on a refused play(). Browsers without the API decide alone.
  const activation = (navigator as Navigator & ActivationState).userActivation;
  if (activation && !activation.isActive) return;
  for (const listener of [...listeners]) listener();
}

/**
 * Calls `listener` synchronously inside every user activation until the
 * returned function unsubscribes it. Listeners run in the capture phase, so
 * they see the press before any click handler does.
 */
export function onUserActivation(listener: Listener): () => void {
  if (typeof document === 'undefined') return () => {};
  if (!armed) {
    armed = true;
    ACTIVATION_EVENTS.forEach(event => document.addEventListener(event, notify, true));
  }
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/**
 * True once the reader has pressed anything on this page. Before that, every
 * browser refuses to start audio, so callers skip sounds instead of queueing
 * them for a surprise on the first click. Browsers without the
 * UserActivation API are treated as active and decide for themselves.
 */
export function hasUserActivation(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (navigator as Navigator & ActivationState).userActivation?.hasBeenActive ?? true;
}

/** 0.1 s of silence, used to unlock a deck that has no track yet. */
function silentWav(): string {
  const samples = 800;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + samples, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true); view.setUint32(28, 8000, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  text(36, 'data'); view.setUint32(40, samples, true);
  bytes.fill(128, 44);
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`;
}

/** The two <audio> elements the theme music plays on ("decks"), one pair per page. */
export interface MusicDecks {
  elements: [HTMLAudioElement, HTMLAudioElement];
  /** Played once inside a press, so Safari lets them play outside one later. */
  unlocked: boolean;
}

declare global {
  interface Window {
    /** Kept on window because the inline boot cover creates them before the app bundle runs. */
    __btMusicDecks?: MusicDecks;
  }
}

/**
 * The page's music decks. The boot cover (`cover/boot.ts`) may already have
 * made and unlocked them in a "Los geht’s" pressed before the app was ready;
 * `theme-music.ts` then plays on those same elements.
 */
export function musicDecks(): MusicDecks {
  window.__btMusicDecks ??= { elements: [new Audio(), new Audio()], unlocked: false };
  return window.__btMusicDecks;
}

/**
 * Call inside a press: plays each deck muted for a moment, so Safari allows it
 * later. A deck for which `inUse` is true is already starting a track and is
 * left alone.
 */
export function unlockMusicDecks(inUse: (audio: HTMLAudioElement) => boolean = () => false): void {
  const decks = musicDecks();
  decks.unlocked = true;
  const silent = silentWav();
  for (const audio of decks.elements) {
    if (inUse(audio)) continue;
    const borrowed = !audio.getAttribute('src');
    if (borrowed) audio.src = silent;
    audio.muted = true;
    audio.play().then(() => {
      if (!inUse(audio)) audio.pause();
    }).catch(() => {}).finally(() => {
      audio.muted = false;
      // Still the silence: a track loaded in the meantime keeps its source.
      if (borrowed && audio.getAttribute('src') === silent) audio.removeAttribute('src');
    });
  }
}
