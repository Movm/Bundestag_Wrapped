import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from 'playwright/test';

const weeks = JSON.parse(readFileSync(new URL('../public/data/woche/index.json', import.meta.url), 'utf8'));
const [latest] = weeks;

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

for (const width of [320, 768, 1280]) {
  test(`the latest week fits ${width}px and passes Axe`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/woche');
    await expect(page.getByRole('navigation', { name: 'Die wichtigsten Debatten' }).getByRole('link')).toHaveText(latest.themen.map((topic: string) => new RegExp(`^${topic}`)));
    await expect(page.locator('#debatten details')).toHaveCount(latest.debatten);
    await page.locator('#debatten summary').first().click();
    await expect(page.locator('.woche-sources a').first()).toHaveAttribute('href', /^https:\/\/dserver\.bundestag\.de\/btd\/\d+\/\d{3}\/\d{7}\.pdf$/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(results.violations).toEqual([]);
  });
}

test('an unknown week says so and leads to the latest one', async ({ page }) => {
  await page.goto('/woche/2020-01-01');
  await expect(page.getByRole('status')).toHaveText('Für diese Woche gibt es keine Zusammenfassung.');
  await page.getByRole('link', { name: 'Zur neuesten Woche' }).click();
  await expect(page.locator('#debatten')).toBeVisible();
});

test('the archive opens an older week at its own address', async ({ page }) => {
  const oldest = weeks[weeks.length - 1];
  await page.goto('/woche');
  await expect(page.locator('#archiv').getByRole('link')).toHaveCount(weeks.length);
  await page.locator(`#archiv a[href="/woche/${oldest.von}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/woche/${oldest.von}$`));
  await expect(page.locator('#debatten details')).toHaveCount(oldest.debatten);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});
