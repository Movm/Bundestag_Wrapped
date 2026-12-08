import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAudioStore } from '@/stores/audioStore';
import { ThemeMusicManager } from './theme-music';
import { unlockMusicDecks } from './audio-unlock';

/** A media element whose play() the test resolves or refuses by hand. */
class FakeAudio {
  static all: FakeAudio[] = [];
  loop = false;
  preload = '';
  volume = 0;
  muted = false;
  currentTime = 0;
  paused = true;
  src = '';
  plays: { resolve: () => void; reject: (error: unknown) => void }[] = [];
  constructor() { FakeAudio.all.push(this); }
  getAttribute(name: string) { return name === 'src' && this.src ? this.src : null; }
  removeAttribute() { this.src = ''; }
  load() {}
  pause() { this.paused = true; }
  play() {
    return new Promise<void>((resolve, reject) => {
      this.plays.push({
        resolve: () => { this.paused = false; resolve(); },
        reject,
      });
    });
  }
}

const refused = () => new DOMException('The request is not allowed', 'NotAllowedError');
const press = () => document.dispatchEvent(new Event('pointerdown'));
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
/** The deck carrying a track (the unlock's muted play is ignored). */
const deckWith = (path: string) => FakeAudio.all.find(audio => audio.src.includes(path))!;

describe('ThemeMusicManager', () => {
  beforeEach(() => {
    FakeAudio.all = [];
    delete window.__btMusicDecks;
    vi.stubGlobal('Audio', FakeAudio);
    useAudioStore.getState().setMuted(false);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('does not count a refused start as playing and retries on the next press', async () => {
    const music = new ThemeMusicManager();
    music.playTheme('bass-rock');
    const deck = deckWith('bass-rock');
    deck.plays[0].reject(refused());
    await flush();
    expect(music.getCurrentTheme()).toBeNull();

    press();
    const retry = deck.plays.at(-1)!;
    expect(deck.plays.length).toBeGreaterThan(1);
    retry.resolve();
    await flush();
    expect(music.getCurrentTheme()).toBe('bass-rock');
  });

  it('starts the primed track synchronously inside the "Los geht’s" click', () => {
    const music = new ThemeMusicManager();
    music.prime('bass-rock');
    music.startPrimed();
    expect(deckWith('bass-rock').plays).toHaveLength(1);
  });

  it('lets the newest track win when an older start resolves late', async () => {
    const music = new ThemeMusicManager();
    music.playTheme('bass-rock');
    const first = deckWith('bass-rock');
    first.plays[0].resolve();
    await flush();

    music.playTheme('stand-up');
    const second = deckWith('stand-up');
    music.playTheme('bass-rock'); // reader scrolls straight back
    second.plays[0].resolve();
    await flush();
    expect(music.getCurrentTheme()).toBe('bass-rock');
    expect(second.paused).toBe(true);
  });

  it('remembers the wanted track while muted and starts it on unmute', async () => {
    const music = new ThemeMusicManager();
    useAudioStore.getState().setMuted(true);
    music.playTheme('bass-rock');
    expect(FakeAudio.all.every(audio => audio.plays.length === 0)).toBe(true);

    useAudioStore.getState().setMuted(false);
    music.resume();
    deckWith('bass-rock').plays.at(-1)!.resolve();
    await flush();
    expect(music.getCurrentTheme()).toBe('bass-rock');
  });

  it('plays on the decks a "Los geht’s" on the boot cover already unlocked', async () => {
    unlockMusicDecks(); // the boot cover's click, before the app bundle ran
    const unlocked = window.__btMusicDecks!.elements;
    expect(unlocked.every(audio => (audio as unknown as FakeAudio).plays.length === 1)).toBe(true);

    const music = new ThemeMusicManager();
    music.playTheme('bass-rock'); // after the press, from the section effect
    const deck = deckWith('bass-rock');
    expect(unlocked).toContain(deck);
    expect(FakeAudio.all).toHaveLength(2);
    (deck.plays.at(-1)!).resolve();
    await flush();
    expect(music.getCurrentTheme()).toBe('bass-rock');
  });
});
