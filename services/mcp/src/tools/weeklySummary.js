/**
 * MCP tool for the weekly summaries of Bundestag sitting weeks.
 *
 * The website is the single source: `pnpm woche` publishes the documents under
 * /data/woche/, this tool reads them live, so a new week needs no MCP release.
 * A whole week is ~25k tokens, so the overview leaves out positions and quotes
 * and one debate at a time carries them.
 */

import { z } from 'zod';
import { config } from '../config.js';
import { getCachedApiResponse, cacheApiResponse } from '../utils/cache.js';

const NAME = 'bundestag_weekly_summary';

async function fetchDocument(name) {
  const cached = getCachedApiResponse(`woche/${name}`, {});
  if (cached) return cached;
  const response = await fetch(`${config.website.url}/data/woche/${name}.json`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(config.website.timeout)
  });
  if (!response.ok) throw new Error(`Weekly summary "${name}" not reachable: HTTP ${response.status}`);
  const document = await response.json();
  cacheApiResponse(`woche/${name}`, {}, document);
  return document;
}

/** "21/6807" → https://dserver.bundestag.de/btd/21/068/2106807.pdf */
export function drucksacheUrl(number) {
  const [period, id] = number.split('/');
  const padded = id.padStart(5, '0');
  return `https://dserver.bundestag.de/btd/${period}/${padded.slice(0, 3)}/${period}${padded}.pdf`;
}

function protocolUrl(number) {
  const [period, id] = number.split('/');
  return `https://dserver.bundestag.de/btp/${period}/${period}${id.padStart(3, '0')}.pdf`;
}

function withLinks({ drucksache, beschlussempfehlung, ...decision }) {
  const link = (nummer) => ({ nummer, url: drucksacheUrl(nummer) });
  return {
    ...decision,
    ...(drucksache && { drucksache: link(drucksache) }),
    ...(beschlussempfehlung && { beschlussempfehlung: link(beschlussempfehlung) })
  };
}

const withoutQuote = ({ zitat: _zitat, ...decision }) => decision;

/** The Monday of the week that contains the given day. */
function mondayOf(date) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

export const weeklySummaryTool = {
  name: NAME,
  description: `Summary of a Bundestag sitting week: every debate with its topic, what it was about, and the decisions with votes and links to the original Drucksachen (PDF).
Without arguments it returns the latest summarised week; \`date\` picks the week containing that day. \`debateId\` (from the overview) returns one debate with each faction's position and the verbatim quotes behind it.
The texts are written by a language model from the official plenary protocols (linked). In decisions, \`dafuer\`/\`dagegen\` refer to the motion itself; with \`ablehnung_empfohlen\`, a "ja" in \`stimmen\` is a vote to reject it. Question times and items without debate are not covered. Texts are in German.`,
  inputSchema: {
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((value) => new Date(value).toJSON()?.startsWith(value), 'Not a calendar date')
      .optional().describe('Any day of the sitting week, YYYY-MM-DD. Default: the latest summarised week'),
    debateId: z.string().optional().describe('Debate id from the overview, e.g. "21/118#1"')
  },
  async handler({ date, debateId } = {}) {
    try {
      const weeks = await fetchDocument('index');
      const availableWeeks = weeks.map(({ von, tage }) => ({ week: von, days: tage }));
      let entry = date ? weeks.find((week) => week.von === mondayOf(date)) : weeks[0];
      if (!entry) return { success: true, found: false, message: `No summary for the week of ${date}.`, availableWeeks };

      let week = await fetchDocument(entry.von);
      let debate = week.debatten.find(({ id }) => id === debateId);
      // An id names its debate on its own, so it is also found without the matching date.
      for (const other of debateId && !debate && !date ? weeks.slice(1) : []) {
        const candidate = await fetchDocument(other.von);
        debate = candidate.debatten.find(({ id }) => id === debateId);
        if (debate) {
          [entry, week] = [other, candidate];
          break;
        }
      }
      if (debateId && !debate) return { success: true, found: false, message: `No debate "${debateId}" in the summaries.`, availableWeeks };

      const page = `${config.website.url}/woche/${entry.von}`;
      const sessions = week.sitzungen.map(({ nummer, datum }) => ({ nummer, datum, protocolUrl: protocolUrl(nummer) }));
      const base = { success: true, found: true, source: 'bundestag-wrapped.de', aiGenerated: true, week: entry.von };
      if (debate) {
        return {
          ...base,
          url: `${page}#debatte-${debate.id.replace(/\W/g, '-')}`,
          session: sessions.find(({ nummer }) => debate.id.startsWith(`${nummer}#`)),
          debate: { ...debate, beschluesse: debate.beschluesse.map(withLinks) }
        };
      }
      return {
        ...base,
        url: page,
        sessions,
        highlights: week.schwerpunkte,
        // Agenda items from which on the machine-readable protocol breaks off.
        incomplete: week.unvollstaendig,
        debates: week.debatten.map(({ positionen: _positionen, beschluesse, ...rest }) => ({
          ...rest,
          beschluesse: beschluesse.map((decision) => withoutQuote(withLinks(decision)))
        })),
        availableWeeks
      };
    } catch (err) {
      return { error: true, message: err.message, tool: NAME };
    }
  }
};
