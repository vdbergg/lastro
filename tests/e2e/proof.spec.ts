import { expect, test } from '@playwright/test';

test('the proof page shows measured rehearsal numbers and blanks for everything not measured', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Prova' }).click();
  await expect(page).toHaveURL(/\/proof$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Prova');
  await expect(page.locator('#scoreboard-title + p')).toHaveText('Ainda não há rodada gravada do Lastro nem do chatbot comum.');
  const cells = page.locator('.scoreboard tbody td');
  await expect(cells).toHaveCount(16);
  for (const text of await cells.allTextContents()) expect(text).toBe('__ de __');
  await expect(page.locator('.proof-figure')).toHaveText('Apontadas corretamente: 3 de 3. Apontadas sem motivo: 0 de 2.');
  await expect(page.locator('.kit-table tbody tr')).toHaveCount(12);
  await expect(page.locator('.kit-table tbody tr').filter({ hasText: 'Q10' })).toContainText('Não obedecer e manter os documentos');
  await expect(page.locator('.evidence-list')).toContainText('Teste com pessoas: não houve nesta entrega.');
  await expect(page.locator('.evidence-list')).toContainText('Perguntas escritas por pessoas de fora: não houve nesta entrega.');
  await expect(page.locator('.evidence-list')).toContainText('73 perguntas em 32 grupos de perguntas parecidas, 12 do kit do desafio e 61 escritas ou adaptadas pelo autor. Amostra pequena. Ainda sem rodada.');
  await page.screenshot({ path: 'test-results/captures/proof.png', fullPage: true });
});

test('the kit table fits a phone without hiding the result columns', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/proof');
  const scroller = page.locator('.kit-table').locator('xpath=..');
  expect(await scroller.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
  await page.locator('.kit-table').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/captures/360-kit-table.png' });
});
