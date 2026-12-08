import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderHead } from './prerender-heads.mjs';
import { fullTitle, speakerStoryMeta } from '../src/components/seo/route-meta.ts';

const template = readFileSync(path.resolve(import.meta.dirname, '../index.html'), 'utf8');
const page = { title: 'A "B" <c> & d', description: 'Beschreibung', canonical: 'https://bundestag-wrapped.de/x', siteName: 'Bundestag Wrapped 2026' };

describe('route heads', () => {
  it('builds the title the SEO component renders', () => {
    expect(fullTitle('Suche', 'Bundestag Wrapped 2026')).toBe('Suche | Bundestag Wrapped 2026');
    expect(fullTitle(null, 'Bundestag Wrapped')).toBe('Bundestag Wrapped · Deine Bundestagsstatistiken');
  });

  it('describes a speaker without a spirit animal', () => {
    expect(speakerStoryMeta({ name: 'Ada Beispiel', party: 'SPD', speeches: 3, totalWords: 1200 }).description)
      .toBe('Ada Beispiel (SPD): 3 Reden im Bundestag. Entdecke die persönlichen Statistiken.');
  });

  it('fills every fallback tag of the real index.html and escapes the values', () => {
    const html = renderHead(template, page);
    expect(html).toContain('<title data-seo-fallback>A &quot;B&quot; &lt;c> &amp; d</title>');
    expect(html).toContain('<link data-seo-fallback rel="canonical" href="https://bundestag-wrapped.de/x" />');
    expect(html).toContain('property="og:url" content="https://bundestag-wrapped.de/x"');
    expect(html).toContain('property="og:site_name" content="Bundestag Wrapped 2026"');
    expect(html).not.toContain('name="robots"');
    expect(renderHead(template, { ...page, noIndex: true })).toContain('name="robots" content="noindex"');
  });

  it('fails loudly when index.html loses a fallback tag', () => {
    expect(() => renderHead(template.replace(/<link data-seo-fallback rel="canonical"[^>]*>/, ''), page)).toThrow(/no fallback tag/);
  });
});
