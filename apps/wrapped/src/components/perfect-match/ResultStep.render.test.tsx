import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureSite } from '@/lib/site';
import type { MatchResult } from '@/lib/perfect-match';
import { ResultStep } from './ResultStep';

vi.mock('@/hooks/useDataQueries', () => ({ useSpeakerPortraits: () => ({}) }));

const matches: MatchResult[] = Array.from({ length: 10 }, (_, i) => ({ slug: `mp-${i + 1}`, name: `Abgeordnete ${i + 1}`, party: 'GRÜNE', pct: 91 - i, animal: null, reasons: [] }));
let container: HTMLDivElement;
let root: Root;
let share: ReturnType<typeof vi.fn>;

beforeEach(() => {
  share = vi.fn(async () => undefined);
  Object.defineProperty(navigator, 'share', { configurable: true, value: share });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  configureSite({ embedded: false });
});

async function renderResult() {
  await act(async () => root.render(
    <MemoryRouter initialEntries={['/2026/perfect-match?x=1']}>
      <ResultStep matches={matches} profileUrl={slug => `/2026/abgeordnete/${slug}`} onRestart={() => {}} />
    </MemoryRouter>,
  ));
}

function buttonNamed(label: string) {
  return [...container.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === label || b.textContent === label);
}

/** Like the cards at the given ranks (1-based), skip the rest. */
async function swipe(likes: number[]) {
  for (let rank = 1; rank <= matches.length; rank += 1) {
    await act(async () => { buttonNamed(likes.includes(rank) ? 'Merken' : 'Weiter, nicht merken')?.click(); });
  }
}

function summaryNames() {
  return [...container.querySelectorAll('.pm-matches .pm-match__name')].map(el => el.textContent);
}

async function shareResult() {
  await renderResult();
  await swipe([1]);
  const button = buttonNamed('Ergebnis teilen');
  await act(async () => { button?.click(); });
}

describe('ResultStep share url', () => {
  it('shares the page url in the browser', async () => {
    await shareResult();
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: window.location.href }));
  });

  it('shares the site url of the router path when embedded', async () => {
    configureSite({ embedded: true });
    await shareResult();
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://bundestag-wrapped.de/2026/perfect-match?x=1' }));
  });
});

describe('ResultStep swipe stack', () => {
  it('shows the cards best first and counts through all of them', async () => {
    await renderResult();
    expect(container.querySelector('[aria-roledescription="Karte"]')?.getAttribute('aria-label')).toContain('Platz 1 von 10: Abgeordnete 1');
    await act(async () => { buttonNamed('Weiter, nicht merken')?.click(); });
    expect(container.querySelector('[aria-roledescription="Karte"]:not([inert])')?.getAttribute('aria-label')).toContain('Platz 2 von 10: Abgeordnete 2');
  });

  it('decides the top card with the arrow keys', async () => {
    await renderResult();
    const card = container.querySelector<HTMLElement>('[aria-roledescription="Karte"]');
    await act(async () => { card?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); });
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe('Abgeordnete 1 gemerkt');
  });

  it('lists only the liked matches afterwards, in rank order', async () => {
    await renderResult();
    await swipe([7, 2]);
    expect(summaryNames()).toEqual(['Abgeordnete 2', 'Abgeordnete 7']);
  });

  it('falls back to all matches when none was liked', async () => {
    await renderResult();
    await swipe([]);
    expect(summaryNames()).toHaveLength(10);
  });
});
