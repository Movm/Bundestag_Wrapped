/**
 * Shared Theme Music Types and Constants
 *
 * Every background track lives in TRACKS with its file, credit and licence;
 * the credits page (MusicCreditsSection) is generated from it. Which track
 * plays in which section is decided per edition (config/<edition>/music.json,
 * see ./editions.ts); editions without that file use SECTION_THEMES below.
 */

interface License { name: string; url: string }
const CC_BY_NC_ND_4: License = { name: 'CC BY-NC-ND 4.0', url: 'https://creativecommons.org/licenses/by-nc-nd/4.0/' };
const CC_BY_NC_ND_3: License = { name: 'CC BY-NC-ND 3.0', url: 'https://creativecommons.org/licenses/by-nc-nd/3.0/' };
// Uppbeat Essentials plan: the Basic License covers apps and websites, and keeps covering
// what was first published during the subscription (clauses 2.1, 4.1.2, 4.1.5, 5.4).
const UPPBEAT_LICENSE: License = { name: 'Uppbeat Basic License', url: 'https://uppbeat.io/uppbeat-basic-license' };
const FMA = { name: 'Free Music Archive', url: 'https://freemusicarchive.org' };
const UPPBEAT = { name: 'Uppbeat', url: 'https://uppbeat.io' };
// A Pro-plan cover (07.12.2026, Suno id 197b8053) of a song first made on the free plan, downloaded
// with a Pro credit: remixes of your own songs are commercially usable (help.suno.com/en/articles/9604993),
// and the right survives cancelling Pro. The free-plan original itself is not.
const SUNO = { name: 'Suno', url: 'https://suno.com' };
const SUNO_TERMS: License = { name: 'Suno-Nutzungsbedingungen', url: 'https://suno.com/terms' };
const JAMENDO = { name: 'Jamendo', url: 'https://www.jamendo.com' };

export interface Track {
  path: string;
  title: string;
  artist: string;
  license: License;
  /** Where the file came from, when its tags name one. */
  source?: { name: string; url: string };
  /** Seconds to skip at the start; the file itself stays unedited (no-derivatives licences). */
  start?: number;
}

export const TRACKS = {
  // 2025 edition
  night: { path: '/sounds/broke-for-free-night-owl.mp3', title: 'Night Owl', artist: 'Broke For Free', license: CC_BY_NC_ND_4, source: FMA },
  mutant: { path: '/sounds/holiznacc0-mutant-club.mp3', title: 'Mutant Club', artist: 'HoliznaCC0', license: CC_BY_NC_ND_4, source: FMA },
  starling: { path: '/sounds/podington-bear-starling.mp3', title: 'Starling', artist: 'Podington Bear', license: CC_BY_NC_ND_4, source: FMA },
  industrial: { path: '/sounds/ikillya-godsize.mp3', title: 'Godsize', artist: 'IKILLYA', license: CC_BY_NC_ND_4, source: FMA },
  spacey: { path: '/sounds/chromix-i-know-youre-out-there.mp3', title: 'I Know You\'re Out There', artist: 'Chromix', license: CC_BY_NC_ND_4, source: FMA },
  playful: { path: '/sounds/kidkanevil-dza-nuff-stickers.mp3', title: 'Nuff Stickers', artist: 'Kidkanevil & DZA', license: CC_BY_NC_ND_4, source: FMA },
  chiptune: { path: '/sounds/kevin-macleod-hyperfun.mp3', title: 'Hyperfun', artist: 'Kevin MacLeod', license: CC_BY_NC_ND_4, source: FMA },
  loveice: { path: '/sounds/lopkerjo-love-others-ice.mp3', title: 'Love Others ICE', artist: 'Lopkerjo', license: CC_BY_NC_ND_4, source: FMA },
  popular: { path: '/sounds/sarah-rasines-cancion-popular.mp3', title: 'Canción Popular', artist: 'Sarah Rasines', license: CC_BY_NC_ND_4, source: FMA },
  reverse: { path: '/sounds/broke-for-free-living-in-reverse.mp3', title: 'Living In Reverse', artist: 'Broke For Free', license: CC_BY_NC_ND_4, source: FMA },
  reflections: { path: '/sounds/jonas-the-plugexpert-apc-reflections-gobot-rmx.mp3', title: 'APC Reflections', artist: 'jonas the plugexpert', license: CC_BY_NC_ND_4, source: FMA },
  hustle: { path: '/sounds/kevin-macleod-hustle.mp3', title: 'Hustle', artist: 'Kevin MacLeod', license: CC_BY_NC_ND_4, source: FMA },
  rhodes: { path: '/sounds/kevin-macleod-dirt-rhodes.mp3', title: 'Dirt Rhodes', artist: 'Kevin MacLeod', license: CC_BY_NC_ND_4, source: FMA },
  // 2026 edition (licences as stated in the files' own tags)
  // Starts where the fade-in ends; the singing sets in half a second later.
  'only-alone': { path: '/sounds/basxhkzir-only-alone.mp3', title: 'Only Alone', artist: 'BASXHKZIR', license: CC_BY_NC_ND_3, source: JAMENDO, start: 3.5 },
  saturday: { path: '/sounds/crumbsnatchers-saturday.mp3', title: 'Saturday', artist: 'CrumbSnatchers', license: CC_BY_NC_ND_3, source: JAMENDO },
  // Uppbeat; the long ones cut to their first 90 s with a 2 s fade-out, like the tracks they replace.
  'bass-rock': { path: '/sounds/wake-yourself-up-bass-rock.mp3', title: 'Bass Rock', artist: 'Wake Yourself Up', license: UPPBEAT_LICENSE, source: UPPBEAT },
  'what-a-feeling': { path: '/sounds/hey-pluto-what-a-feeling.mp3', title: 'What A Feeling!', artist: 'Hey Pluto!', license: UPPBEAT_LICENSE, source: UPPBEAT },
  'low-rider': { path: '/sounds/sensho-low-rider.mp3', title: 'Low Rider', artist: 'SENSHO', license: UPPBEAT_LICENSE, source: UPPBEAT },
  magic: { path: '/sounds/mood-maze-magic.mp3', title: 'Magic', artist: 'Mood Maze', license: UPPBEAT_LICENSE, source: UPPBEAT },
  'roast-chilli': { path: '/sounds/mood-maze-roast-chilli.mp3', title: 'Roast Chilli', artist: 'Mood Maze', license: UPPBEAT_LICENSE, source: UPPBEAT },
  'life-is-a-party': { path: '/sounds/tyler-duncan-life-is-a-party.mp3', title: 'Life Is A Party', artist: 'Tyler Duncan', license: UPPBEAT_LICENSE, source: UPPBEAT },
  // Written for the Timmy chapter; the first 55 seconds with a 2 s fade-out.
  timmy: { path: '/sounds/suno-er-hat-sich-das-nicht-ausgesucht.mp3', title: 'Er hat sich das nicht ausgesucht', artist: 'KI-Slop', license: SUNO_TERMS, source: SUNO },
  // Cut from 30 s, two seconds before its first full section.
  'stand-up': { path: '/sounds/color-parade-stand-up.mp3', title: 'Stand Up', artist: 'Color Parade', license: UPPBEAT_LICENSE, source: UPPBEAT },
} as const satisfies Record<string, Track>;

export type ThemeType = keyof typeof TRACKS;
export const THEME_IDS = Object.keys(TRACKS) as ThemeType[];

export const THEME_PATHS = Object.fromEntries(THEME_IDS.map(id => [id, TRACKS[id].path])) as Record<ThemeType, string>;

export const THEME_TRACK_INFO = Object.fromEntries(
  THEME_IDS.map(id => [id, { title: TRACKS[id].title, artist: TRACKS[id].artist }]),
) as Record<ThemeType, { title: string; artist: string }>;

export const SECTION_THEMES: Record<string, ThemeType> = {
  // Main intro - chill atmospheric start
  intro: 'night',

  // Topics section - electronic club
  topics: 'mutant',
  'party-topics': 'mutant',

  // Vocabulary & Signature section - soft hiphop
  vocabulary: 'reflections',
  signature: 'reflections',

  // Speeches & Speakers section - energetic
  speeches: 'hustle',
  speakers: 'hustle',

  // Drama section - heavy dramatic
  drama: 'industrial',

  // Discriminatory section - serious spacey
  discriminatory: 'spacey',

  // Common words section - mellow smooth
  'common-words': 'rhodes',

  // Moin section - regional folk charm
  moin: 'popular',

  // Swiftie easter egg - chiptune fun
  swiftie: 'chiptune',

  // Tone analysis - mellow reflective
  tone: 'loveice',

  // Gender analysis - funky
  gender: 'playful',

  // Share - energetic
  share: 'hustle',

  // Finale - light airy ending
  finale: 'starling',
};

// Volume settings
export const THEME_VOLUME = 0.35;
export const CROSSFADE_DURATION = 1000; // 1 second

// Track info display settings
export const TRACK_INFO_DISPLAY_DURATION = 3000; // 3 seconds

/** The section a slide belongs to, e.g. 'quiz-topics' → 'topics'. */
export function sectionOfSlide(slideId: string): string {
  // Perfect Match and "Das war …" open the finale and already play its music.
  if (slideId === 'outro' || slideId === 'match') return 'finale';
  return slideId === 'intro' ? 'intro' : slideId.replace(/^(intro|quiz|info|reveal|chart|details)-/, '');
}

/** Default mapping (2025 and every edition without its own music.json). */
export function getThemeForSlide(slideId: string): ThemeType {
  return SECTION_THEMES[sectionOfSlide(slideId)] || 'night';
}
