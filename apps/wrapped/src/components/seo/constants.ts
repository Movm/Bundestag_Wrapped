export const SITE_CONFIG = {
  siteName: 'Bundestag Wrapped',
  siteUrl: 'https://bundestag-wrapped.de',
  defaultTitle: 'Bundestag Wrapped · Deine Bundestagsstatistiken',
  defaultDescription:
    'Entdecke die Sprache des Bundestags mit interaktiven, editionsbasierten Statistiken.',
  // PNGs are served immutable for a year: a new image needs a new file name.
  defaultOgImage: '/og-2026.png',
  defaultOgImageAlt: 'Bundestag Wrapped 2026: 630 Sitze als Halbkreis, davor ein pinker Adler',
} as const;

export const PAGE_META = {
  home: {
    title: null, // Uses default title
    description: SITE_CONFIG.defaultDescription,
  },
  search: {
    title: 'Suche',
    description:
      'Durchsuche alle Bundestagsreden des Jahres nach Abgeordneten, Themen und Wörtern.',
  },
  speakers: {
    title: 'Abgeordnete',
    description:
      'Finde deine Abgeordneten im Bundestag und entdecke ihre persönlichen Statistiken und Wrapped-Profile.',
  },
  construction: {
    title: '2026 im Bau',
    description:
      'Bundestag Wrapped 2026 ist in Arbeit: Reden, Wörter und Jugendwörter aus dem Bundestag, bald hier. Der MCP-Server bleibt erreichbar.',
  },
  privacy: {
    title: 'Datenschutz',
    description:
      'Datenschutzerklärung für Bundestag Wrapped. Keine Cookies und keine verpflichtende Datenerhebung.',
  },
  terms: {
    title: 'Nutzungsbedingungen',
    description:
      'Nutzungsbedingungen für Bundestag Wrapped: Hinweise zu Datenquellen, Nutzung, MCP-Server, Lizenzen und Haftung.',
  },
  mcp: {
    title: 'MCP-Server',
    description:
      'Verbinde Claude, ChatGPT oder Mistral mit dem echten Bundestag: Drucksachen, Reden, Gesetzgebung und Abstimmungen. Kostenlos, ohne Anmeldung.',
  },
  mcpTechnik: {
    title: 'MCP-Server: Technische Details',
    description:
      'Technische Referenz des Bundestag-MCP-Servers: 38 nur-lesende Tools, Filter, Sortierung, Endpoint und Datenquellen für Entwickler:innen.',
  },
  week: {
    title: 'Die Woche im Bundestag',
    description:
      'Worüber der Bundestag gestritten und was er beschlossen hat: die Debatten einer Sitzungswoche mit den Positionen aller Fraktionen, belegt mit Zitaten.',
  },
  documentation: {
    title: 'Dokumentation',
    description:
      'Methodik und technische Dokumentation zu Bundestag Wrapped. Erfahre, wie die Sprachanalyse funktioniert.',
  },
} as const;
