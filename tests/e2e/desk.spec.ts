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
  await expect(page.locator('.review-intro')).toContainText('Cada resposta já dada é comparada');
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

test('the next rule lists its predicted impact with the three controls', async ({ page }) => {
  await page.goto('/desk?date=2026-11-30');
  await page.getByRole('link', { name: 'Regulamento, versão 3, vale a partir de 01/01/2027' }).click();
  await expect(page).toHaveURL(/proposal=regulamento-v3/);
  const result = page.locator('.rehearsal-result');
  await expect(result.locator('.rehearsal-summary')).toContainText('Com a regra nova (Regulamento, versão 3');
  await expect(result.locator('.rule-before del')).toContainText('30 dias corridos');
  await expect(result.locator('.rule-after mark')).toContainText('15 dias corridos');
  const controls = result.locator('.control-list li');
  await expect(controls.nth(0)).toHaveClass(/needs-review/);
  await expect(controls.nth(0)).toContainText('Precisa de revisão: Regulamento, item 7.2 muda em 01/01/2027.');
  await expect(controls.nth(1)).toHaveClass(/needs-review/);
  await expect(controls.nth(1)).toContainText('A pergunta cita outro item, que remete a este.');
  await expect(controls.nth(2)).toHaveClass(/holds/);
  await expect(controls.nth(2)).toContainText('Não cita nada que muda.');
  await result.getByText(/Perguntas de referência que precisam de revisão/).click();
  await expect(result.locator('.changed-list li').first()).toBeVisible();
  await expect(result).toContainText('Nada foi aplicado.');
  await expect(page.locator('main')).not.toContainText(/suspens/i);
  await page.screenshot({ path: 'test-results/captures/desk-rehearsal.png', fullPage: true });
});

test('a new fee item shows the questions that get an answer', async ({ page }) => {
  await page.goto('/desk?date=2026-11-30&proposal=taxas-v2');
  await page.getByText(/Perguntas de referência que precisam de revisão/).click();
  await expect(page.locator('.changed-list li')).toHaveCount(2);
  await expect(page.locator('.changed-list')).toContainText('Pode passar a ter resposta: Tabela de taxas, item 2.3 começa a valer em 01/01/2027.');
  await expect(page.locator('.control-list')).toHaveCount(0);
});

test('the FAQ revision answers a question that had no answer', async ({ page }) => {
  await page.goto('/desk?date=2026-11-30&proposal=faq-v2');
  const gap = page.locator('.control-list li').filter({ hasText: 'Estava sem resposta nos documentos' });
  await expect(gap).toContainText('Como eu peço o extrato das minhas cotas?');
  await expect(gap).toContainText('Pode passar a ter resposta: Perguntas frequentes, item 4.4 começa a valer em 15/12/2026.');
  await expect(page.locator('.control-list li.holds')).toHaveCount(1);
  await expect(page.locator('.rule-after mark').filter({ hasText: 'extrato' })).toHaveCount(1);
  await expect(page.locator('main')).not.toContainText(/suspens/i);
  await page.screenshot({ path: 'test-results/captures/desk-faq-revision.png', fullPage: true });
});

test('a question that must abstain is not promised an answer by a new item', async ({ page }) => {
  await page.goto('/desk?date=2026-11-30&proposal=faq-v2');
  await page.getByText(/Perguntas de referência que precisam de revisão/).click();
  const trap = page.locator('.changed-list li').filter({ hasText: 'Em até 5 dias úteis o dinheiro cai na conta?' });
  await expect(trap).toContainText('Precisa de revisão: Perguntas frequentes, item 4.4 começa a valer em 15/12/2026.');
  await expect(trap).not.toContainText('Pode passar a ter resposta');
  await expect(page.locator('.changed-list li').filter({ hasText: 'Como eu peço o extrato das minhas cotas?' })).toContainText('Pode passar a ter resposta');
});
