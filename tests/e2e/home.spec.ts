import { expect, test } from '@playwright/test';

test('home shows the fictional notice and switches language', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('note')).toContainText('FICTÍCIO');
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page.getByRole('note')).toContainText('FICTIONAL');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('health reads the schema from the local database', async ({ request }) => {
  const response = await request.get('/health');
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ schema: '5' });
});

test('pages refuse to be framed and keep answer links out of the referrer', async ({ request }) => {
  const response = await request.get('/');
  expect(response.headers()['x-frame-options']).toBe('DENY');
  expect(response.headers()['referrer-policy']).toBe('same-origin');
});
