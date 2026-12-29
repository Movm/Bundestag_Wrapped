import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { drucksacheUrl, weeklySummaryTool } from '../src/tools/weeklySummary.js';

// The documents the website publishes, so a format change there breaks here.
const published = new URL('../../../apps/wrapped/public', import.meta.url);

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (url) => Response.json(JSON.parse(readFileSync(published.pathname + new URL(url).pathname, 'utf8')))));
});
afterEach(() => vi.unstubAllGlobals());

describe('bundestag_weekly_summary', () => {
  it('builds the PDF address of a Drucksache', () => {
    expect(drucksacheUrl('21/6807')).toBe('https://dserver.bundestag.de/btd/21/068/2106807.pdf');
    expect(drucksacheUrl('21/789')).toBe('https://dserver.bundestag.de/btd/21/007/2100789.pdf');
    expect(drucksacheUrl('20/14450')).toBe('https://dserver.bundestag.de/btd/20/144/2014450.pdf');
  });

  it('returns the latest week without positions and quotes', async () => {
    const result = await weeklySummaryTool.handler({});
    expect(result.week).toBe(result.availableWeeks[0].week);
    expect(result.debates.length).toBeGreaterThan(10);
    expect(JSON.stringify(result)).not.toMatch(/"zitat"|"positionen"/);
  });

  it('finds the week of any day in it and links the original documents', async () => {
    const result = await weeklySummaryTool.handler({ date: '2026-12-20' });
    expect(result.week).toBe('2026-12-14');
    const [law] = result.debates.find(({ id }) => id === '21/118#1').beschluesse;
    expect(law.drucksache).toEqual({ nummer: '21/6807', url: 'https://dserver.bundestag.de/btd/21/068/2106807.pdf' });
    expect(law.beschlussempfehlung.nummer).toBe('21/9936');
  });

  it('returns one debate with its quotes, also from an older week', async () => {
    const result = await weeklySummaryTool.handler({ debateId: '21/62#3' });
    expect(result.week).toBe('2026-03-02');
    expect(result.url).toBe('https://bundestag-wrapped.de/woche/2026-03-02#debatte-21-62-3');
    expect(result.debate.positionen[0].beleg.zitat).toBeTruthy();
  });

  it('says what exists when a week or debate does not', async () => {
    expect(await weeklySummaryTool.handler({ date: '2026-01-07' })).toMatchObject({ found: false, availableWeeks: expect.any(Array) });
    expect(await weeklySummaryTool.handler({ debateId: '21/1#1' })).toMatchObject({ found: false });
    expect(z.object(weeklySummaryTool.inputSchema).safeParse({ date: '2026-02-31' }).success).toBe(false);
  });
});
