import { expect, test } from 'playwright/test';

test.use({ serviceWorkers: 'allow' });
test.skip(({ browserName }) => browserName !== 'chromium', 'Service worker requests are intercepted in Chromium.');

test('a controlled navigation gets the latest HTML online and the stored app shell offline', async ({ context, page }) => {
  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.route('**/?pwa-check=online', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>New Wrapped build</title>',
  }));
  const online = await page.goto('/?pwa-check=online');
  expect(online?.fromServiceWorker()).toBe(true);
  await expect(page).toHaveTitle('New Wrapped build');

  await context.setOffline(true);
  const offline = await page.goto('/?pwa-check=offline');
  expect(offline?.fromServiceWorker()).toBe(true);
  await expect(page.locator('#root')).toHaveCount(1);
});
