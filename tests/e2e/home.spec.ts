import { expect, test } from '@playwright/test';

test('home shows the fictional notice and switches language', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('FICTÍCIO')).toBeVisible();
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page.getByText('FICTIONAL')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('health reads the schema from the local database', async ({ request }) => {
  const response = await request.get('/health');
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ schema: '1' });
});
