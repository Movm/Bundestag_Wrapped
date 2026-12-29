import { queryOptions } from '@tanstack/react-query';
import { assetUrl } from '@/lib/site';

/** Written by `noun-analysis weekly-summary --publish-to` (services/analysis). */
export interface Decision {
  gegenstand: string;
  ausgang: 'angenommen' | 'abgelehnt' | 'überwiesen' | 'offen';
  zitat: string;
  /** Numbers like "21/6807": the motion or bill itself, and the committee's recommendation on it. */
  drucksache?: string;
  beschlussempfehlung?: string;
  /** The vote was on a recommendation to reject: a "ja" in `stimmen` means "reject". `dafuer` is always about the motion. */
  ablehnung_empfohlen?: true;
  stimmen?: { ja: number; nein: number; enthaltung: number };
  dafuer?: string[];
  dagegen?: string[];
  enthalten?: string[];
}

export interface Position {
  fraktion: string;
  position: string;
  beleg: { rede: string; person: string; zitat: string };
}

export interface Debate {
  id: string;
  titel: string;
  thema: string;
  worum_es_ging: string;
  reden: number;
  positionen: Position[];
  beschluesse: Decision[];
}

export interface Week {
  von: string;
  sitzungen: { nummer: string; datum: string }[];
  schwerpunkte: string[];
  unvollstaendig: string[];
  debatten: Debate[];
}

export interface WeekEntry {
  von: string;
  tage: string[];
  debatten: number;
  themen: string[];
}

async function fetchDocument<T>(name: string): Promise<T> {
  const response = await fetch(assetUrl(`/data/woche/${name}.json`));
  // An unknown week can also answer with the app shell, depending on the server.
  if (!response.ok || !response.headers.get('content-type')?.includes('json')) throw new Error(`Week document ${name}: ${response.status}`);
  return response.json() as Promise<T>;
}

export const weekIndexQuery = queryOptions({ queryKey: ['woche'], queryFn: () => fetchDocument<WeekEntry[]>('index') });
export const weekQuery = (von: string) => queryOptions({ queryKey: ['woche', von], queryFn: () => fetchDocument<Week>(von) });

const PARTY_ORDER = ['Bundesregierung', 'CDU/CSU', 'AfD', 'SPD', 'GRÜNE', 'DIE LINKE'];

/** The same order in every debate: the government, then the factions by size. */
export function sortPositions(positions: Position[]): Position[] {
  const rank = (party: string) => (PARTY_ORDER.indexOf(party) + 1 || PARTY_ORDER.length + 1);
  return [...positions].sort((a, b) => rank(a.fraktion) - rank(b.fraktion));
}

const NAMES: Record<string, string> = { GRÜNE: 'Grüne', 'DIE LINKE': 'Die Linke' };
export const partyName = (party: string) => NAMES[party] ?? party;

export type Tone = 'yes' | 'no' | 'referred' | 'none';
export const OUTCOME: Record<Decision['ausgang'], { label: string; tone: Tone }> = {
  angenommen: { label: 'Angenommen', tone: 'yes' },
  abgelehnt: { label: 'Abgelehnt', tone: 'no' },
  überwiesen: { label: 'In die Ausschüsse', tone: 'referred' },
  offen: { label: 'Ergebnis fehlt', tone: 'none' },
};

/** One label for a whole debate. A passed law outweighs the motions voted on with it. */
export function debateOutcome({ beschluesse }: Debate): { label: string; tone: Tone } {
  if (beschluesse.length === 0) return { label: 'Ohne Beschluss', tone: 'none' };
  if (beschluesse.some(d => d.ausgang === 'angenommen' && /gesetz/i.test(d.gegenstand))) return { label: 'Gesetz angenommen', tone: 'yes' };
  const outcomes = new Set(beschluesse.map(d => d.ausgang));
  return outcomes.size === 1 ? OUTCOME[beschluesse[0].ausgang] : { label: 'Mehrere Beschlüsse', tone: 'referred' };
}

const list = new Intl.ListFormat('de');

/** "Dafür: CDU/CSU und SPD. Dagegen: AfD." */
export function describeVote({ dafuer = [], dagegen = [], enthalten = [] }: Decision): string {
  const sides = [['Dafür', dafuer], ['Dagegen', dagegen], ['Enthalten', enthalten]] as const;
  return sides.filter(([, parties]) => parties.length).map(([label, parties]) => `${label}: ${list.format(parties.map(partyName))}.`).join(' ');
}

/** "21/6807" → the PDF on the Bundestag's document server. */
export function drucksacheUrl(number: string): string {
  const [period, id] = number.split('/');
  const padded = id.padStart(5, '0');
  return `https://dserver.bundestag.de/btd/${period}/${padded.slice(0, 3)}/${period}${padded}.pdf`;
}

/** The original papers behind a decision. */
export function decisionSources({ drucksache, beschlussempfehlung }: Decision): { label: string; number: string }[] {
  return [
    ...(drucksache ? [{ label: 'Drucksache', number: drucksache }] : []),
    ...(beschlussempfehlung ? [{ label: 'Beschlussempfehlung', number: beschlussempfehlung }] : []),
  ];
}

const parse = (iso: string) => new Date(`${iso}T12:00:00Z`);
const format = (iso: string, options: Intl.DateTimeFormatOptions) => parse(iso).toLocaleDateString('de-DE', { ...options, timeZone: 'Europe/Berlin' });
export const weekday = (iso: string) => format(iso, { weekday: 'long' });
export const dayAndMonth = (iso: string) => format(iso, { day: 'numeric', month: 'long' });
export const monthAndYear = (iso: string) => format(iso, { month: 'long', year: 'numeric' });

export { weekRange } from './week-range.ts';
