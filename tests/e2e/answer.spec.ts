import { expect, test } from '@playwright/test';

test('the example question is already answered on first load, with a checked passage', async ({ page }) => {
  await page.goto('/?date=2026-10-28');
  const card = page.getByRole('article');
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Não.');
  await expect(card).toContainText('a partir de 30 dias corridos depois da compra');
  await expect(card).toContainText('O prazo de liquidação não está definido nesta base.');
  await expect(card).toContainText('Trecho conferido com o documento');
  await expect(card.locator('.fictional-tag')).toHaveText('FICTÍCIO');
  await expect(card).toContainText('Resposta simulada para teste de tela');
  await page.screenshot({ path: 'test-results/captures/answer-card.png', fullPage: true });
});

test('the notice about the fictional scenario and personal data sits with the field before sending', async ({ page }) => {
  await page.goto('/');
  const field = page.getByLabel('Sua pergunta');
  await expect(field).toHaveAttribute('aria-describedby', 'ask-notice');
  await expect(page.locator('#ask-notice')).toHaveText('Pergunte só sobre o cenário fictício. Não digite dados pessoais.');
});

test('sending a question leads to an opaque id, never the question text', async ({ page }) => {
  await page.goto('/?date=2026-11-10');
  await page.getByLabel('Sua pergunta').fill('posso transferir minhas cotas para outro cotista');
  await page.getByRole('button', { name: 'Perguntar' }).click();
  await expect(page).toHaveURL(/\?a=q9m4&date=2026-11-10$/);
  expect(page.url()).not.toMatch(/transferir|cotas/);
  await expect(page.getByRole('article').getByRole('heading', { level: 2 })).toHaveText('Não.');
});

test('Enter sends the question', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Sua pergunta').fill('Como declaro isso no imposto de renda?');
  await page.getByLabel('Sua pergunta').press('Enter');
  await expect(page).toHaveURL(/a=p3x8/);
});

test('a question with no simulated answer says so without putting the text in the URL', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Sua pergunta').fill('Qual câmbio vocês usam?');
  await page.getByRole('button', { name: 'Perguntar' }).click();
  await expect(page).toHaveURL(/unknown=1/);
  expect(page.url()).not.toMatch(/c%C3%A2mbio|cambio/);
  await expect(page.locator('.mock-only')).toContainText('só as perguntas de exemplo têm resposta');
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(page.getByLabel('Sua pergunta')).toHaveValue('');
});

test('the no-answer card is a distinct state, with the request number and the closest passage', async ({ page }) => {
  await page.goto('/?a=p3x8&date=2026-10-28');
  const card = page.getByRole('article');
  await expect(card).toContainText('Sem resposta nos documentos');
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Isso não está nos documentos. Não vou adivinhar.');
  await expect(card).toContainText('pedido nº L-014');
  await expect(card.getByRole('blockquote')).toHaveText('Esta base não contém regras de declaração de imposto de renda.');
  await expect(card.locator('.fictional-tag')).toHaveText('FICTÍCIO');
  await expect(card).not.toContainText('Trecho conferido');
  await page.screenshot({ path: 'test-results/captures/no-answer-card.png', fullPage: true });
});

test('the same question has no answer before the rule existed and an answer after', async ({ page }) => {
  await page.goto('/?a=q9m4&date=2026-09-15');
  await expect(page.getByRole('article')).toContainText('Nenhum trecho da versão que vale nesta data trata disso.');
  await page.goto('/?a=q9m4&date=2026-10-15');
  await expect(page.getByRole('article').getByRole('blockquote')).toHaveText('Não é permitida a transferência de cotas entre cotistas.');
});

test('the rail shows the answer each version gives to the current question', async ({ page }) => {
  await page.goto('/?date=2026-10-28');
  await expect(page.locator('.ruler-band-name strong')).toHaveText([' · Não.', ' · Não.', ' · Sim.']);
  await page.goto('/?a=p3x8&date=2026-10-28');
  await expect(page.locator('.ruler-band-name strong')).toHaveText([' · Sem resposta', ' · Sem resposta']);
});

test('only the cited passages are highlighted, and the rest of the document is one click away', async ({ page }) => {
  await page.goto('/?date=2026-10-28');
  const cited = page.locator('.document-item.cited');
  await expect(cited.locator('mark')).toHaveText(['O pedido de resgate pode ser apresentado a partir de 30 dias corridos após a aquisição.']);
  const whole = page.locator('.whole-document');
  await expect(whole.locator('#item-regulamento-1\\.1')).toBeHidden();
  await whole.locator('summary').click();
  await expect(whole.locator('#item-regulamento-1\\.1')).toBeVisible();
});
