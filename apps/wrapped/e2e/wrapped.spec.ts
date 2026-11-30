import { answerQuiz, jumpToSlide, expectInlineQuizResult, storyStart } from './story-navigation';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from 'playwright/test';

import { installEditionFixtures } from './fixtures';

test.beforeEach(async ({ page }) => {
  await installEditionFixtures(page);
});

async function scrollToNextSlide(page: Page, currentSlide: string, nextSlide: string) {
  const current = page.locator(`[data-slide-id="${currentSlide}"]`);
  await scrollSequentially(page, currentSlide);
  await expect(current).toBeVisible();
  await scrollSequentially(page, nextSlide);
}

async function scrollSequentially(page: Page, slide: string) {
  await page.locator(`[data-slide-id="${slide}"]`).evaluate((section) => {
    section.parentElement?.scrollTo({ top: section.offsetTop, behavior: 'instant' });
  });
  await expect(page.locator(`[data-slide-id="${slide}"]`)).toHaveAttribute('data-active', 'true');
}

async function finishFiniteAnimations(page: Page) {
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      if (animation.effect?.getTiming().iterations === Infinity) continue;
      try {
        animation.finish();
      } catch {
        // Some browser-managed animations cannot be advanced programmatically.
      }
    }
  });
}

test('redirects to the fixture current edition and starts a keyboard-operable journey', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/2025$/);

  const start = storyStart(page);
  await start.focus();
  await expect(start).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-slide-id="info-disclaimer"]')).toBeVisible();
  await expect(page.locator('[data-slide-id^="quiz-"]')).toHaveCount(6);
});

test('omits only the unavailable speech quiz group for its fixture edition', async ({ page }) => {
  await page.goto('/2026');
  await expect(page.locator('[data-slide-id="quiz-speeches"]')).toHaveCount(0);
  await expect(page.locator('[data-slide-id="quiz-topics"]')).toHaveCount(1);
  await expect(page.locator('[data-slide-id^="quiz-"]')).toHaveCount(5);
});

test('completes the fixture journey with a quiz gate, mixed answers, and the active plan', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/2025');

  await storyStart(page).click();
  await expect(page.locator('[data-slide-id="info-disclaimer"]')).toBeVisible();

  const activeSlides = [
    'info-disclaimer', 'intro-topics', 'quiz-topics', 'info-topics', 'reveal-topics', 'info-party-topics', 'reveal-party-topics',
    'intro-vocabulary', 'quiz-signature', 'info-signature', 'reveal-signature', 'intro-speeches', 'quiz-speeches', 'info-speeches',
    'chart-speeches', 'intro-drama', 'quiz-drama', 'info-drama', 'reveal-drama', 'intro-common-words', 'quiz-common-words',
    'reveal-common-words', 'quiz-gender', 'info-gender', 'reveal-gender', 'share',
  ];

  for (const [index, slide] of activeSlides.entries()) {
    const nextSlide = activeSlides[index + 1];
    if (!nextSlide) break;

    const section = page.locator(`[data-slide-id="${slide}"]`);
    if (slide.startsWith('quiz-')) {
      const answers = section.getByRole('button');
      await answerQuiz(page, slide, slide !== 'quiz-signature');
      // Feedback stays on the slide until the user explicitly continues.
      await expect(answers.first()).toBeDisabled();
      await expectInlineQuizResult(page);
      await scrollToNextSlide(page, slide, nextSlide);
      continue;
    }

    await scrollToNextSlide(page, slide, nextSlide);
  }

  await expect(page.locator('[data-slide-id="share"]')).toContainText('Jetzt sind die anderen dran.');
  await expect(page.locator('[data-slide-id^="quiz-"]')).toHaveCount(6);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('quiz-storage-v2'))).toContain('"quiz-signature":false');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('quiz-storage-v2'))).toContain('"quiz-topics":true');
  await scrollToNextSlide(page, 'share', 'outro');
  await expect(page.locator('[data-slide-id="outro"]').getByRole('heading', { name: /Bundestag\s*Wrapped/i })).toBeVisible();
  await scrollToNextSlide(page, 'outro', 'next');
  const next = page.locator('[data-slide-id="next"]');
  await expect(next.getByRole('heading', { name: /so ein Wrapped/i })).toBeVisible();
  await expect(next.getByRole('link', { name: 'Alle Abgeordneten' })).toHaveAttribute('href', /\/abgeordnete$/);
  await scrollToNextSlide(page, 'next', 'finale');
  const finale = page.locator('[data-slide-id="finale"]');
  await expect(finale.getByRole('heading', { name: 'Danke' })).toBeVisible();
  // The credits follow the thanks on their own.
  await expect(finale.getByRole('button', { name: 'Nochmal' })).toBeVisible({ timeout: 8_000 });
  await expect(finale.getByRole('heading', { name: 'Danke & bis bald' })).toBeVisible();
});

test('uses the active edition for share and download output', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (payload: { files: File[]; title: string; url: string }) => {
        window.localStorage.setItem('fixture-share', JSON.stringify({
          filename: payload.files[0]?.name,
          title: payload.title,
          url: payload.url,
        }));
      },
    });
  });
  await page.goto('/2026');
  await jumpToSlide(page, 'share');

  const shareSlide = page.locator('[data-slide-id="share"]');
  await expect(shareSlide.getByRole('heading', { name: /Jetzt sind die anderen dran/ })).toBeVisible();
  await expect(shareSlide.getByRole('button', { name: 'Teilen' }).first()).toBeVisible();

  // At 1280×720 the buttons sit below the fold. Firefox snaps Playwright's click-time
  // scroll-into-view onto the next slide (`scroll-snap-type: y mandatory`), leaving this
  // one inert; focus scrolls within the slide in every browser, so activate by keyboard.
  const downloadPromise = page.waitForEvent('download');
  await shareSlide.getByRole('button', { name: 'Speichern' }).first().press('Enter');
  expect((await downloadPromise).suggestedFilename()).toBe('bundestag-wrapped-2026.png');

  await shareSlide.getByRole('button', { name: 'Teilen' }).first().press('Enter');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('fixture-share'))).toBe(JSON.stringify({
    filename: 'bundestag-wrapped-2026.png',
    title: 'Mein Fixture Wrapped 2026',
    url: new URL('/2026', page.url()).href,
  }));
});

test('keeps annual navigation, share FAB and its dialog accessible', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (payload: { files?: File[]; title?: string; url?: string }) => {
        localStorage.setItem('fixture-fab-share', JSON.stringify({
          filename: payload.files?.[0]?.name,
          title: payload.title,
          url: payload.url,
        }));
      },
    });
  });
  await page.goto('/2026/abgeordnete?fixture=yes#directory');
  await expect(page.getByRole('link', { name: 'Bundestag Wrapped - Zur Startseite' })).toHaveAttribute('href', '/2026?fixture=yes#directory');
  const menuTrigger = page.getByRole('button', { name: 'Menü öffnen' });
  await menuTrigger.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: 'Dokumentation' })).toHaveAttribute('href', '/2026/dokumentation?fixture=yes#directory');
  await page.keyboard.press('Escape');
  await expect(menuTrigger).toBeFocused();

  await page.goto('/2026');
  await jumpToSlide(page, 'reveal-drama');
  const trigger = page.getByRole('button', { name: 'Diese Folie teilen' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Diese Folie teilen' });
  await expect(dialog).toBeVisible();
  const results = await new AxeBuilder({ page }).include('dialog[open]').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(results.violations).toEqual([]);

  const close = dialog.getByRole('button', { name: 'Teilen schließen' });
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Teilen', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();

  const downloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  expect((await downloadPromise).suggestedFilename()).toBe('bundestag-wrapped-2026-drama.png');
  await dialog.getByRole('button', { name: 'Teilen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('fixture-fab-share'))).toBe(JSON.stringify({
    filename: 'bundestag-wrapped-2026-drama.png',
    title: 'Fixture Wrapped 2026',
    url: new URL('/2026', page.url()).href,
  }));
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('restores different answers when switching between annual routes', async ({ page }) => {
  await page.goto('/2025');
  await storyStart(page).click();
  await jumpToSlide(page, 'quiz-topics');
  await answerQuiz(page, 'quiz-topics', true);

  await page.goto('/2026');
  await jumpToSlide(page, 'quiz-topics');
  const secondEditionAnswers = page.locator('[data-slide-id="quiz-topics"]').getByRole('button');
  await expect(secondEditionAnswers.first()).toBeEnabled();
  await answerQuiz(page, 'quiz-topics', false);

  await page.goto('/2025');
  await jumpToSlide(page, 'quiz-topics');
  await expect(page.locator('[data-slide-id="quiz-topics"]').getByRole('button').first()).toBeDisabled();
  await expect(page.locator('[data-slide-id="quiz-topics"] [data-testid="quiz-result"]')).toHaveText(/Deine Antwort ist richtig\./);
  const scopes = await page.evaluate(() => JSON.parse(localStorage.getItem('quiz-storage-v2') ?? '{}').state?.answersByScope);
  expect(scopes['quiz:2025:fixture-a']['quiz-topics']).toBe(true);
  expect(scopes['quiz:2026:fixture-b']['quiz-topics']).toBe(false);
});

test('retains speaker answers until restart and uses edition-safe share output', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (payload: { files?: File[]; title?: string; url?: string }) => {
        localStorage.setItem('fixture-speaker-share', JSON.stringify({
          filename: payload.files?.[0]?.name,
          title: payload.title,
          url: payload.url,
        }));
      },
    });
  });
  await page.goto('/2026/wrapped/shared-speaker');
  await page.evaluate(() => {
    localStorage.setItem('speaker-quiz-storage-v2', JSON.stringify({
      state: { answersByScope: { 'speaker-quiz:shared-speaker:2026:fixture-b': { 'shared-speaker': true } } },
      version: 0,
    }));
  });
  await page.reload();
  await jumpToSlide(page, 'speaker-share');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('speaker-quiz-storage-v2'))).toContain('speaker-quiz:shared-speaker:2026:fixture-b');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Speichern' }).click();
  expect((await downloadPromise).suggestedFilename()).toBe('bundestag-wrapped-2026-bea-ausgabe-zwei.png');
  await page.getByRole('button', { name: 'Teilen' }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('fixture-speaker-share'))).toBe(JSON.stringify({
    filename: 'bundestag-wrapped-2026-bea-ausgabe-zwei.png',
    title: 'Bea Ausgabe Zwei · Fixture Wrapped 2026',
    url: new URL('/2026/wrapped/shared-speaker', page.url()).href,
  }));

  await expect(page.getByRole('button', { name: 'Nochmal ansehen' })).toBeVisible();
  await page.getByRole('button', { name: 'Nochmal ansehen' }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('speaker-quiz-storage-v2'))).not.toContain('speaker-quiz:shared-speaker:2026:fixture-b');
  await expect(page.locator('[data-slide-id="speaker-intro"]')).toBeVisible();
});

test('shares the annual URL without a file when native file sharing is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (payload: { files?: File[]; title?: string; url?: string }) => {
        localStorage.setItem('fixture-url-share', JSON.stringify({
          fileCount: payload.files?.length ?? 0,
          title: payload.title,
          url: payload.url,
        }));
      },
    });
  });
  await page.goto('/2026');
  await jumpToSlide(page, 'reveal-drama');
  await page.getByRole('button', { name: 'Diese Folie teilen' }).click();
  await page.getByRole('dialog', { name: 'Diese Folie teilen' }).getByRole('button', { name: 'Teilen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('fixture-url-share'))).toBe(JSON.stringify({
    fileCount: 0,
    title: 'Fixture Wrapped 2026',
    url: new URL('/2026', page.url()).href,
  }));
});

test('keeps the annual shell hidden until its manifest is validated', async ({ page }) => {
  let releaseManifest = () => {};
  let markRequested = () => {};
  const requested = new Promise<void>((resolve) => { markRequested = resolve; });
  const blocked = new Promise<void>((resolve) => { releaseManifest = resolve; });
  await page.route('**/data/fixtures/2026/manifest.json', async (route) => {
    markRequested();
    await blocked;
    await route.fallback();
  });

  const navigation = page.goto('/2026/abgeordnete');
  await requested;
  await expect(page.getByRole('status', { name: 'Seite wird geladen' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bundestag Wrapped - Zur Startseite' })).toHaveCount(0);
  releaseManifest();
  await navigation;
  await expect(page.getByRole('link', { name: 'Bundestag Wrapped - Zur Startseite' })).toHaveAttribute('href', '/2026');
});

test('restarts only the active annual scope from the keyboard-operated menu', async ({ page }) => {
  await page.goto('/2026');
  await page.evaluate(() => {
    localStorage.setItem('quiz-storage-v2', JSON.stringify({
      state: { answersByScope: {
        'quiz:2025:fixture-a': { 'quiz-topics': true },
        'quiz:2026:fixture-b': { 'quiz-topics': false },
      } },
      version: 0,
    }));
    localStorage.setItem('bundestag-wrapped-progress:2025:fixture-a', JSON.stringify({ currentSection: 'quiz-topics', savedAt: Date.now() }));
    localStorage.setItem('bundestag-wrapped-progress:2026:fixture-b', JSON.stringify({ currentSection: 'quiz-topics', savedAt: Date.now() }));
  });
  await page.reload();

  const menuTrigger = page.getByRole('button', { name: 'Menü öffnen' });
  await menuTrigger.focus();
  await page.keyboard.press('Enter');
  const restart = page.getByRole('button', { name: 'Neu starten' });
  await restart.focus();
  await page.keyboard.press('Enter');
  await expect(storyStart(page)).toBeVisible();

  const state = await page.evaluate(() => ({
    progress2025: localStorage.getItem('bundestag-wrapped-progress:2025:fixture-a'),
    progress2026: localStorage.getItem('bundestag-wrapped-progress:2026:fixture-b'),
    quiz: JSON.parse(localStorage.getItem('quiz-storage-v2') ?? '{}').state?.answersByScope,
  }));
  expect(state.progress2025).not.toBeNull();
  expect(state.progress2026).toBeNull();
  expect(state.quiz['quiz:2025:fixture-a']).toEqual({ 'quiz-topics': true });
  expect(state.quiz['quiz:2026:fixture-b']).toEqual({});
});

test('renders documentation statistics from each edition payload instead of global values', async ({ page }) => {
  await page.goto('/2025/dokumentation');
  await expect(page.getByText('10', { exact: true })).toBeVisible();
  await expect(page.getByText('Fraktionen')).toBeVisible();

  await page.goto('/2026/dokumentation');
  await expect(page.getByText('20', { exact: true })).toBeVisible();
  await expect(page.getByText('5', { exact: true })).toHaveCount(2);
});

test('runs Axe against the annual start, answered quiz, search, speaker index, profile, and controlled error routes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const scan = async () => {
    // Axe must inspect the final visual state, not a partially transparent
    // frame from Motion's route entrance animation.
    await finishFiniteAnimations(page);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(results.violations).toEqual([]);
  };

  await page.goto('/2025');
  await expect(storyStart(page)).toBeVisible();
  await scan();
  await storyStart(page).click();
  await jumpToSlide(page, 'quiz-topics');
  const answer = page.locator('[data-slide-id="quiz-topics"]').getByRole('button').first();
  await answer.focus();
  await page.keyboard.press('Enter');
  await expect(answer).toBeDisabled();
  await expectInlineQuizResult(page);
  await scan();

  for (const path of ['/2025/suche', '/2025/abgeordnete', '/2025/abgeordnete/shared-speaker', '/does-not-exist']) {
    await page.goto(path);
    if (path === '/does-not-exist') {
      await expect(page.getByText('Fehler beim Laden', { exact: true })).toBeVisible();
    } else {
      await expect(page.locator('#main-content')).toBeVisible();
    }
    await scan();
  }
});

test('keeps an index result and its destinations within the active preview edition', async ({ page }) => {
  await page.goto('/2026/abgeordnete');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://bundestag-wrapped.de/2026/abgeordnete');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow');

  await page.getByRole('textbox', { name: 'Abgeordneten suchen' }).fill('Bea');
  const profile = page.getByRole('link', { name: 'Bea Ausgabe Zwei Partei Beta' });
  await expect(profile).toHaveAttribute('href', '/2026/abgeordnete/shared-speaker');
  await expect(page.getByRole('link', { name: 'Wrapped', exact: true })).toHaveAttribute('href', '/2026/abgeordnete/shared-speaker/quiz');
  await expect(page.getByText('Alex Ausgabe Eins')).toHaveCount(0);
});

test('does not retain a same-slug profile or canonical from another edition', async ({ page }) => {
  await page.goto('/2025/abgeordnete/shared-speaker');
  await expect(page.getByRole('heading', { name: 'Alex Ausgabe Eins' })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://bundestag-wrapped.de/2025/abgeordnete/shared-speaker');

  const profileResponse = page.waitForResponse('**/data/fixtures/2026/speakers/shared-speaker.json');
  await page.goto('/2026/abgeordnete/shared-speaker');
  expect((await profileResponse).ok()).toBeTruthy();
  await expect(page.getByRole('heading', { name: 'Bea Ausgabe Zwei' })).toBeVisible();
  await expect(page.getByText('Alex Ausgabe Eins')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://bundestag-wrapped.de/2026/abgeordnete/shared-speaker');
  await expect(page.getByRole('link', { name: 'Alle Abgeordneten' })).toHaveAttribute('href', '/2026/abgeordnete');
  await expect(page.getByRole('link', { name: 'Reden durchsuchen' })).toHaveAttribute('href', /\/2026\/suche\?tab=speeches/);
});

test('loads the active edition speech fixture through the profile search route', async ({ page }) => {
  await page.goto('/2026/suche?tab=speeches&q=Bea');
  await expect(page.getByRole('link', { name: 'Zurück zur Startseite' })).toHaveAttribute('href', '/2026');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://bundestag-wrapped.de/2026/suche');
  await expect(page.locator('[role="tabpanel"] p').first()).toHaveText(/1\s+Reden gefunden/);
  await expect(page.getByRole('button', { name: /Bea Ausgabe Zwei/ })).toBeVisible();
  await expect(page.getByText(/Fixture-Rede 2026/)).toBeVisible();
  await expect(page.getByText('Alex Ausgabe Eins')).toHaveCount(0);
});

test('unknown editions stay in a controlled, accessible error state', async ({ page }) => {
  await page.goto('/does-not-exist');
  await expect(page.getByText('Fehler beim Laden', { exact: true })).toBeVisible();
  await expect(page.getByText('Unknown edition: does-not-exist', { exact: true })).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(results.violations).toEqual([]);
});
