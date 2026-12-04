import { expect, test, type Page } from '@playwright/test';
import { limitsPort } from '../../playwright.config';

const ask = async (page: Page, text: string) => {
  await page.getByRole('textbox').first().fill(text);
  await page.getByRole('button', { name: 'Perguntar' }).click();
};

test('with free questions off, an unknown question says so and the ruler, documents and examples still work', async ({ page }) => {
  await page.goto('/?date=2026-10-28');
  await ask(page, 'Posso transferir minhas cotas para outra pessoa?');
  await expect(page.getByRole('status')).toHaveText(
    'Sua pergunta não foi enviada. Nesta versão, só as perguntas de exemplo têm resposta: perguntas escritas por visitantes estão desligadas. Os documentos continuam na aba Documentos.',
  );
  await page.screenshot({ path: 'test-results/captures/free-questions-off.png', fullPage: true });

  await page.getByRole('link', { name: 'Posso pedir o resgate 20 dias depois de investir?' }).click();
  await expect(page.getByRole('article').getByRole('blockquote')).toContainText('30 dias corridos');
  await expect(page.getByRole('slider')).toBeVisible();
  await page.goto('/documents');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test.describe('protected preview', () => {
  test.use({ baseURL: `http://localhost:${limitsPort}` });

  test('refuses access without the password and admits it with the password', async ({ request, playwright }) => {
    const refused = await request.get('/');
    expect(refused.status()).toBe(401);
    expect(refused.headers()['www-authenticate']).toContain('Basic');
    expect(await refused.text()).toContain('Prévia protegida por senha.');
    const withPassword = await playwright.request.newContext({ baseURL: `http://localhost:${limitsPort}`, httpCredentials: { username: 'demo', password: 'e2e-password' } });
    expect((await withPassword.get('/')).status()).toBe(200);
    await withPassword.dispose();
  });
});

test.describe('past the hourly limit', () => {
  test.use({ baseURL: `http://localhost:${limitsPort}`, httpCredentials: { username: 'demo', password: 'e2e-password' } });

  test('shows the version in the footer', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('footer.disclaimer')).toContainText('Versão e2e0000.');
  });

  test('shows when free questions resume, with no error page, and examples still answer', async ({ page }) => {
    await page.goto('/?date=2026-10-28');
    await ask(page, 'Posso transferir minhas cotas para outra pessoa?');
    await expect(page.getByRole('status')).toHaveText(
      /^Sua pergunta não foi enviada, e isto não é um erro do site\. .* por hora\. Você pode escrever de novo a partir de \d{2}\/\d{2}, \d{2}:00, horário de Brasília\. Enquanto isso, as perguntas de exemplo continuam respondendo\.$/,
    );
    await expect(page.getByRole('textbox').first()).toHaveValue('Posso transferir minhas cotas para outra pessoa?');
    await page.screenshot({ path: 'test-results/captures/free-questions-held.png', fullPage: true });

    await page.goto('/?date=2026-10-28&lang=en');
    await page.getByRole('textbox').first().fill('Can I transfer my units to someone else?');
    await page.getByRole('button', { name: 'Ask' }).click();
    await expect(page.getByRole('status')).toContainText('Your question was not sent, and this is not a site error. To share the demo among visitors');
    await page.screenshot({ path: 'test-results/captures/free-questions-held-en.png', fullPage: true });

    await page.getByRole('link', { name: 'Can I request a redemption 20 days after investing?' }).click();
    await expect(page.getByRole('article').getByRole('blockquote')).toBeVisible();
  });
});
