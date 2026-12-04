import { expect, test } from '@playwright/test';

test('the desk queue shows open and resolved requests', async ({ page }) => {
  await page.goto('/desk?date=2026-11-30');
  const queue = page.locator('.queue-list');
  await expect(queue.locator('.queue-item')).toHaveCount(5);
  await expect(queue.locator('.queue-item').filter({ hasText: 'L-016' })).toContainText('Aberto: nenhum documento responde ainda');
  await expect(queue.locator('.queue-item').filter({ hasText: 'L-015' })).toContainText('Respondido por uma regra nova, que vale desde 01/10/2026');
  await page.screenshot({ path: 'test-results/captures/desk-queue.png', fullPage: true });
});

test('the request number on a card opens its case file', async ({ page }) => {
  await page.goto('/?a=p3x8&date=2026-10-28');
  await expect(page.locator('.receipt-id')).toContainText('L-014');
  await page.getByRole('link', { name: 'Ver como o pedido chega à Mesa' }).click();
  await expect(page).toHaveURL(/\/desk\/requests\/L-014\?date=2026-10-28/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ficha do pedido L-014');
  await expect(page.locator('.demo-note')).toContainText('ninguém vai responder');
  const file = page.locator('.case-fields');
  await expect(file).toContainText('Como declaro isso no imposto de renda?');
  await expect(file).toContainText('Perguntado em 28/10/2026');
  await expect(file).toContainText('Documentos que valiam em 28/10/2026');
  await expect(file).toContainText('Perguntas frequentes, item 4.3');
  await expect(file).toContainText('Onde parou');
  await expect(file).toContainText('O que falta');
  await expect(page.locator('.case-file')).toContainText('Papel simulado: Helena, analista de compliance, pessoa FICTÍCIA.');
  await page.screenshot({ path: 'test-results/captures/case-file.png', fullPage: true });
});

test('a resolved request shows the new rule that answers it', async ({ page }) => {
  await page.goto('/desk/requests/L-016?date=2026-12-20');
  await expect(page.locator('.case-resolution')).toContainText('Respondido pela regra nova que vale desde 15/12/2026: Perguntas frequentes, item 4.4.');
  await expect(page.locator('.case-resolution mark')).toContainText('extrato');
});

test('notes stay in the session that wrote them and can be erased', async ({ page, browser }) => {
  await page.goto('/desk/requests/L-013?date=2026-11-30');
  await page.getByLabel('Anotações (nunca viram regra)').fill('Conferir com a equipe de operações.');
  await page.getByRole('button', { name: 'Salvar rascunho' }).click();
  await expect(page.getByRole('status')).toHaveText('Rascunho salvo nesta sessão.');
  await expect(page.getByLabel('Anotações (nunca viram regra)')).toHaveValue('Conferir com a equipe de operações.');

  const other = await browser.newContext();
  const stranger = await other.newPage();
  await stranger.goto('/desk/requests/L-013?date=2026-11-30');
  await expect(stranger.getByLabel('Anotações (nunca viram regra)')).toHaveValue('');
  await other.close();

  await page.getByRole('button', { name: 'Apagar minhas anotações e esta sessão' }).click();
  await expect(page.getByLabel('Anotações (nunca viram regra)')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Apagar minhas anotações e esta sessão' })).toHaveCount(0);
});

test('an unknown request answers 404', async ({ request }) => {
  expect((await request.get('/desk/requests/L-999')).status()).toBe(404);
});

test('a blank draft creates no session', async ({ page, context }) => {
  await page.goto('/desk/requests/L-012?date=2026-11-30');
  await page.getByRole('button', { name: 'Salvar rascunho' }).click();
  expect((await context.cookies()).filter((cookie) => cookie.name === 'lastro_session')).toEqual([]);
});
