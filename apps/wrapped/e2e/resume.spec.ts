import { expect, test, type Page } from 'playwright/test';
import { installEditionFixtures } from './fixtures';
import { storyStart } from './story-navigation';

const PROGRESS_KEY = 'bundestag-wrapped-progress:2026:fixture-b';
const QUIZ_SCOPE = 'quiz:2026:fixture-b';

const slide = (page: Page, id: string) => page.locator(`[data-slide-id="${id}"]`);
const coverButton = (page: Page, name: string) => page.locator('#intro').getByRole('button', { name, exact: true });
const savedSection = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null')?.currentSection ?? null, PROGRESS_KEY);

test.beforeEach(async ({ page }) => {
  await installEditionFixtures(page);
  // Seeded once, not on every load: the tests also reload.
  await page.goto('/2026/dokumentation');
  await page.evaluate(({ key, scope }) => {
    localStorage.setItem(key, JSON.stringify({ currentSection: 'reveal-drama', savedAt: Date.now() }));
    localStorage.setItem('quiz-storage-v2', JSON.stringify({ state: { answersByScope: { [scope]: { 'quiz-topics': true, 'quiz-drama': false } } }, version: 0 }));
  }, { key: PROGRESS_KEY, scope: QUIZ_SCOPE });
});

test('opens on the cover with saved progress and keeps it until the reader decides', async ({ page }) => {
  await page.goto('/2026');
  await expect(coverButton(page, 'Fortsetzen')).toBeVisible();
  await expect(coverButton(page, 'Neu beginnen')).toBeVisible();
  await expect(storyStart(page)).toHaveCount(0);
  await expect(slide(page, 'intro')).toHaveAttribute('data-active', 'true');
  expect(await savedSection(page)).toBe('reveal-drama');
});

test('"Fortsetzen" goes to the saved slide and a reload opens the cover again', async ({ page }) => {
  await page.goto('/2026');
  await coverButton(page, 'Fortsetzen').click();
  await expect(slide(page, 'reveal-drama')).toHaveAttribute('data-active', 'true');
  await expect(slide(page, 'reveal-drama')).toBeInViewport();
  await expect(slide(page, 'reveal-drama').getByRole('heading').first()).toBeVisible();
  expect(await savedSection(page)).toBe('reveal-drama');
  await page.reload();
  await expect(coverButton(page, 'Fortsetzen')).toBeVisible();
  await expect(slide(page, 'intro')).toHaveAttribute('data-active', 'true');
});

test('"Neu beginnen" drops answers and position and starts with the first slide', async ({ page }) => {
  await page.goto('/2026');
  await coverButton(page, 'Neu beginnen').click();
  await expect(slide(page, 'intro')).toHaveAttribute('data-active', 'false');
  const second = await page.locator('[data-slide-id]').nth(1).getAttribute('data-slide-id');
  await expect(slide(page, second!)).toHaveAttribute('data-active', 'true');
  await expect.poll(() => savedSection(page)).toBe(second);
  const quiz = await page.evaluate(() => JSON.parse(localStorage.getItem('quiz-storage-v2') ?? '{}').state?.answersByScope);
  expect(quiz[QUIZ_SCOPE]).toEqual({});
});
