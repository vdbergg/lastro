import { expect, test } from '@playwright/test';

test('a September answer needs review in October and the fee answer still holds', async ({ page }) => {
  await page.goto('/desk?date=2026-10-28');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mesa de compliance');
  const [september, fee] = [page.locator('.review-card').nth(0), page.locator('.review-card').nth(1)];
  await expect(september).toContainText('Resposta dada em 15/09/2026');
  await expect(september).toContainText('Resposta dada: 60 dias corridos depois da compra.');
  await expect(september.locator('.review-status')).toHaveText('Precisa de revisão: Regulamento, item 7.2 mudou em 01/10/2026.');
  await expect(september.locator('del')).toContainText('60 dias corridos');
  await expect(september.locator('mark')).toContainText('30 dias corridos');
  await expect(september).toContainText('a resposta ficaria: 30 dias corridos depois da compra.');
  await expect(september.locator('.review-unchanged')).toContainText('A resposta de 15/09/2026 continua registrada como foi dada.');
  await expect(fee.locator('.review-status')).toHaveText('Continua valendo: Tabela de taxas, item 2.1 não mudou.');
  await expect(page.locator('.review-intro')).toContainText('Impacto previsto');
  await expect(page.locator('main')).not.toContainText(/suspens/i);
  await page.screenshot({ path: 'test-results/captures/desk-review.png', fullPage: true });
});

test('nothing needs review while the same rule is in force', async ({ page }) => {
  await page.goto('/desk?date=2026-09-30');
  await expect(page.locator('.review-card.holds')).toHaveCount(2);
});

test('the old rule links to its item on the documents page', async ({ page }) => {
  await page.goto('/desk?date=2026-10-28');
  await page.getByRole('link', { name: 'Regra antiga' }).click();
  await expect(page).toHaveURL(/\/documents\?date=2026-10-28#regulamento-v1-7\.2$/);
  await expect(page.locator('[id="regulamento-v1-7.2"]')).toBeInViewport();
});

test('a date before the answers were given falls back to the day they were given', async ({ page }) => {
  await page.goto('/desk?date=2020-01-01');
  await expect(page.locator('.review-intro')).toContainText('15/09/2026');
  await expect(page.locator('.review-card.holds')).toHaveCount(2);
});
