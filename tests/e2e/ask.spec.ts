import { expect, test, type Page } from '@playwright/test';

test('cites the rule in force and shows it beside the card with the previous rule struck through', async ({ page }) => {
  await page.goto('/?date=2026-10-28');
  const card = page.getByRole('article');
  await expect(card.getByRole('blockquote')).toContainText('a partir de 30 dias corridos');
  await expect(card).toContainText('Regulamento, versão 2, item 7.2');
  await expect(card).toContainText('Vale de 01/10/2026 a 31/12/2026.');
  await expect(card).toContainText('Regulamento: a versão 3 vale a partir de 01/01/2027.');

  const panel = page.getByRole('complementary');
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Regulamento · versão 2 · FICTÍCIO');
  await expect(panel).toContainText('Vale de 01/10/2026 a 31/12/2026');
  const cited = panel.locator('[aria-current="true"]');
  await expect(cited).toHaveId('item-regulamento-7.2');
  await expect(cited.locator('mark').first()).toContainText('30 dias');
  const oldRule = panel.locator('.old-rule');
  await expect(oldRule.locator('del')).toContainText('60 dias');
  await expect(oldRule).toContainText('Substituído em 01/10/2026');
  await page.screenshot({ path: 'test-results/captures/ask-2026-10-28.png', fullPage: true });
});

test('shows the old rule on a September date, with nothing struck through', async ({ page }) => {
  await page.goto('/?date=2026-09-15');
  await expect(page.getByRole('article').getByRole('blockquote')).toContainText('a partir de 60 dias corridos');
  await expect(page.getByRole('complementary').getByRole('heading', { level: 2 })).toHaveText('Regulamento · versão 1 · FICTÍCIO');
  await expect(page.locator('del')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/captures/ask-2026-09-15.png', fullPage: true });
});

const clearOfStickyHeaders = async (page: Page) => {
  await page.getByRole('link', { name: 'Ver no documento' }).click();
  await expect(page).toHaveURL(/#item-regulamento-7\.2$/);
  const heading = page.locator('#item-regulamento-7\\.2 h3');
  await expect(heading).toBeInViewport();
  const clear = async () => {
    const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
    const [target, band, header] = [await heading.boundingBox(), await box('.fictional-band'), await box('.document-panel header')];
    const sticky = await page.locator('.document-panel header').evaluate((element) => getComputedStyle(element).position === 'sticky');
    const headerInView = sticky && header.y + header.height > 0;
    return target!.y >= band.y + band.height && (!headerInView || (header.y >= band.y + band.height && target!.y >= header.y + header.height));
  };
  const settled = async () => {
    const before = await heading.boundingBox();
    await page.waitForTimeout(200);
    return before!.y === (await heading.boundingBox())!.y;
  };
  await expect.poll(settled).toBe(true);
  expect(await clear()).toBe(true);
};

for (const javaScriptEnabled of [true, false]) {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 360, height: 760 },
  ]) {
    test.describe(`${javaScriptEnabled ? 'with' : 'without'} JavaScript at ${viewport.width} px`, () => {
      test.use({ javaScriptEnabled, viewport });

      test('jumps from the card to the cited item, clear of the sticky headers', async ({ page }) => {
        await page.goto('/?date=2026-10-28');
        await clearOfStickyHeaders(page);
      });
    });
  }
}

test('keeps the date when switching language', async ({ page }) => {
  await page.goto('/?date=2026-09-15');
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/date=2026-09-15/);
  await expect(page.getByRole('complementary').getByRole('heading', { level: 2 })).toHaveText('Rules · version 1 · FICTIONAL');
  await expect(page.getByRole('complementary')).toContainText('The documents are in Portuguese, as published.');
});

test('an empty question returns to the form with the same date', async ({ request }) => {
  const response = await request.post('/', { form: { question: '   ', date: '2026-10-28' }, maxRedirects: 0 });
  expect(response.status()).toBe(303);
  expect(response.headers().location).toBe('/?date=2026-10-28');
});
