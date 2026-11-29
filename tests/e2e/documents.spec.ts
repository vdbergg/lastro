import { expect, test } from '@playwright/test';

test('the documents page shows every document by version, with a timeline and the fictional mark', async ({ page }) => {
  await page.goto('/documents?date=2026-11-29');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Documentos');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Regulamento', 'Tabela de taxas', 'Política de documentos', 'Perguntas frequentes']);
  const regulation = page.locator('.document-entry').filter({ has: page.getByRole('heading', { name: 'Regulamento' }) });
  await expect(regulation.locator('.timeline-band')).toHaveCount(3);
  await expect(regulation.locator('.timeline-band.current')).toContainText('Versão 2 · Vale nesta data');
  await expect(regulation.locator('.timeline-band.after')).toContainText('Passa a valer depois');
  await expect(regulation.locator('details[open] summary')).toContainText('Regulamento · versão 2 · FICTÍCIO');
  await expect(page.locator('.timeline .kicker').first()).toContainText('29/11/2026');
  await expect(page.locator('.fictional-band')).toContainText('FICTÍCIO');
  await page.screenshot({ path: 'test-results/captures/documents.png', fullPage: true });
});

test('an anchor opens the version and lands on the item', async ({ page }) => {
  await page.goto('/documents?date=2026-11-29#regulamento-v1-7.2');
  const item = page.locator('[id="regulamento-v1-7.2"]');
  await expect(item).toBeVisible();
  await expect(item).toContainText('60 dias corridos');
  await expect.poll(() => item.evaluate((element) => Math.round(element.getBoundingClientRect().top))).toBeLessThan(150);
  await page.screenshot({ path: 'test-results/captures/documents-anchor.png' });
});

test('the panel beside the card links to the same item on the documents page', async ({ page }) => {
  await page.goto('/?date=2026-10-28');
  await page.getByRole('link', { name: 'Ver todas as versões deste documento' }).click();
  await expect(page).toHaveURL(/\/documents\?date=2026-10-28#regulamento-v2-7\.2$/);
  await expect(page.locator('.timeline-band.current').first()).toContainText('Versão 2');
  await expect(page.locator('[id="regulamento-v2-7.2"]')).toBeInViewport();
});

test('a date outside the base falls back to its nearest end', async ({ page }) => {
  await page.goto('/documents?date=2020-01-01');
  await expect(page.locator('.timeline .kicker').first()).toContainText('01/01/2026');
  await expect(page.locator('.document-entry').first().locator('.timeline-band.current')).toContainText('Versão 1');
});

test('the documents page works in English at 360 px without horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/documents?lang=en&date=2026-11-29');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Documents');
  await expect(page.locator('.timeline-band.current').first()).toContainText('Valid on this date');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
  await page.screenshot({ path: 'test-results/captures/documents-360-en.png', fullPage: true });
});
