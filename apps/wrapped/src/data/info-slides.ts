/**
 * Info slide content - educational context shown between quiz and reveal
 */

export interface InfoSlideContent {
  emoji: string;
  title: string;
  body: string;
  /** Small label above the title; defaults to "Kurz erklärt", `null` shows none. */
  eyebrow?: string | null;
  /** Exact phrase inside `body` to set as a highlighted block. */
  highlight?: string;
}

export const INFO_SLIDES: Record<string, InfoSlideContent> = {
  'info-disclaimer': {
    emoji: '🧮',
    title: 'So funktioniert’s.',
    eyebrow: null,
    body: 'Bundestag Wrapped hat alle Plenarprotokolle maschinell aufbereitet und durchsucht. Auf Basis dieser Zahlen sind neutrale Analysen über den Bundestag entstanden. Bundestag Wrapped ist politisch neutral, aber nicht demokratisch neutral. Abgeordnete der AfD werden daher gesondert behandelt.',
    highlight: 'Bundestag Wrapped ist politisch neutral, aber nicht demokratisch neutral.',
  },
  'info-word-riser': {
    emoji: '🔤',
    title: 'Wörter im Jahresvergleich',
    body: 'Verglichen werden häufige Wörter, die in beiden Editionen in der Rangliste vorkommen. Neue Einträge werden getrennt erfasst und zählen nicht automatisch als Aufstieg.',
  },
  'info-topics': {
    emoji: '📊',
    title: 'Themen-Analyse',
    body: 'Die Themen der Reden dieser Edition werden ausgewertet, ihre Schwerpunkte vergleichbar gemacht.',
  },
  'info-party-topics': {
    emoji: '',
    title: 'Und die Parteien?',
    body: 'Jede Fraktion hat ihre eigenen Schwerpunkte. Manche Ergebnisse sind erwartbar, andere vielleicht nicht.',
  },
  'info-signature': {
    emoji: '📊',
    title: 'Was macht ein Wort typisch?',
    body: 'Es fällt in einer Fraktion häufig und deutlich häufiger als bei den anderen. Beides zusammen bestimmt den Platz in der Liste.',
  },
  'info-speeches': {
    emoji: '🎤',
    title: 'Wer redet am meisten?',
    body: 'Die Frage nutzt die in dieser Edition gemessene Gesamtwortzahl je Person. Einzelreden werden dafür nicht als eigene Rangliste behauptet.',
  },
  'info-drama': {
    emoji: '🎭',
    title: 'Zwischenrufe im Bundestag',
    body: 'Zwischenrufe sind spontane Reaktionen während Reden. Die Auswertung zeigt die gezählten Werte dieser Edition, ohne daraus eine allgemeine politische Regel abzuleiten.',
  },
  'info-moin': {
    emoji: '🌊',
    title: 'Der SSW im Bundestag',
    body: 'Die Optionen stammen ausschließlich aus den in dieser Edition gezählten Personen. Es werden keine zusätzlichen Namen ergänzt.',
  },
  'info-tone': {
    emoji: '🎭',
    title: 'Tonfall-Profile',
    body: 'Jede Fraktion hat einen eigenen sprachlichen Stil. Sieben Dimensionen von kooperativ bis fordernd und von lösungsorientiert bis konfrontativ ergeben zusammen ein Persönlichkeitsprofil.',
  },
  'info-gender': {
    emoji: '👩‍💼',
    title: 'Redezeit nach Geschlecht',
    body: 'Der Frauenanteil bei Bundestagsreden variiert zwischen Fraktionen. Die Einordnung bezieht sich ausschließlich auf die Daten dieser Edition.',
  },
  'info-discriminatory': {
    emoji: '⚠️',
    title: 'Diskriminierende Sprache',
    body: 'Erfasst werden vier Kategorien: fremdenfeindlich (z.B. "Überfremdung"), homophob (z.B. "Genderideologie"), islamophob (z.B. "Islamisierung") und Dog Whistles (z.B. "Remigration"). Aber wie oft verwenden die Parteien diskriminierende oder herablassende Sprache pro 1000 Wörter?',
  },
};
