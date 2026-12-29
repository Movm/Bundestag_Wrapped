/**
 * The head of a page as plain data. The SEO components render it in the app,
 * and scripts/prerender-heads.mjs writes it into a static index.html per route:
 * link-preview crawlers do not run scripts and only ever see that file.
 */
import { weekRange } from '../woche/week-range.ts';
import { PAGE_META, SITE_CONFIG } from './constants.ts';

export interface RouteMeta {
  title: string | null;
  description: string;
  ogType?: 'website' | 'profile';
}

export function fullTitle(title: string | null | undefined, siteName: string): string {
  return title ? `${title} | ${siteName}` : `${siteName} · Deine Bundestagsstatistiken`;
}

interface StorySpeaker {
  name: string;
  party: string;
  speeches: number;
  totalWords: number;
  spiritAnimal?: { emoji: string; name: string } | null;
}

export function speakerStoryMeta(speaker: StorySpeaker): RouteMeta {
  return {
    title: `${speaker.name} (${speaker.party})`,
    description: speaker.spiritAnimal
      ? `${speaker.name} ist ein ${speaker.spiritAnimal.emoji} ${speaker.spiritAnimal.name}: ` +
        `${speaker.speeches} Reden, ${speaker.totalWords.toLocaleString('de-DE')} Wörter. ` +
        `Entdecke das persönliche Bundestag Wrapped.`
      : `${speaker.name} (${speaker.party}): ${speaker.speeches} Reden im Bundestag. ` +
        `Entdecke die persönlichen Statistiken.`,
    ogType: 'profile',
  };
}

export function mdbProfileMeta(displayName: string, party: string): RouteMeta {
  return {
    title: `${displayName} (${party})`,
    description: `${displayName}: Profil mit Signaturwort, Themen, Reden, Abstimmungen und Nebentätigkeiten aus Bundestag Wrapped.`,
    ogType: 'profile',
  };
}

/** A published week, or the page itself while no week is known. */
export function weekMeta(week?: { tage: string[]; themen: string[] }): RouteMeta {
  if (!week) return PAGE_META.week;
  return {
    title: `${PAGE_META.week.title}, ${weekRange(week.tage)}`,
    description: `${week.themen.join(', ')}: die Debatten im Bundestag mit den Positionen aller Fraktionen, belegt mit Zitaten aus dem Protokoll.`,
  };
}

export const PERFECT_MATCH_META: RouteMeta = {
  title: 'Perfect Match: Wer im Bundestag passt zu dir?',
  description: 'Fraktionen sortieren, Themen ziehen, Wörter und dein Tier wählen: Welche Abgeordneten passen zu dir? Berechnet aus allen Reden des Jahres.',
};

/** Pages of an edition that need no data to describe, keyed by their path below `/<edition>`. */
export const EDITION_PAGES: Record<string, RouteMeta> = {
  '': { title: null, description: SITE_CONFIG.defaultDescription },
  suche: PAGE_META.search,
  abgeordnete: PAGE_META.speakers,
  dokumentation: PAGE_META.documentation,
  'perfect-match': PERFECT_MATCH_META,
};

/** Pages outside any edition, keyed by path. */
export const SITE_PAGES: Record<string, RouteMeta> = {
  '/mcp': PAGE_META.mcp,
  '/mcp/technik': PAGE_META.mcpTechnik,
  '/datenschutz': PAGE_META.privacy,
  '/terms': PAGE_META.terms,
};
