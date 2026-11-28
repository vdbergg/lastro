import { expect, test, type Page } from '@playwright/test';

const quote = (page: Page) => page.getByRole('article').getByRole('blockquote');
const ruler = (page: Page) => page.getByRole('slider');

test('keyboard: September shows 60 days, one version up shows 30 days with 60 struck through', async ({ page }) => {
  await page.goto('/?date=2026-09-15');
  await expect(quote(page)).toContainText('a partir de 60 dias');
  await expect(ruler(page)).toHaveAttribute('aria-valuetext', '15/09/2026, versão 1 do regulamento');
  await page.screenshot({ path: 'test-results/captures/ruler-2026-09-15.png' });

  await ruler(page).focus();
  await ruler(page).press('PageUp');
  await expect(page).toHaveURL(/date=2026-10-01/);
  await expect(quote(page)).toContainText('a partir de 30 dias');
  await expect(page.getByRole('complementary').locator('del')).toContainText('60 dias');
  await expect(ruler(page)).toBeFocused();
  await expect(ruler(page)).toHaveAttribute('aria-valuetext', '01/10/2026, versão 2 do regulamento');
  await page.screenshot({ path: 'test-results/captures/ruler-2026-10-01.png' });
});

test('pointer: dragging from September into October changes version, card and document', async ({ page }) => {
  await page.goto('/?date=2026-09-15');
  const box = (await ruler(page).boundingBox())!;
  const max = Number(await ruler(page).getAttribute('max'));
  const x = (date: number) => box.x + (date / max) * box.width;
  await page.mouse.move(x(257), box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(x(300), box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(page).toHaveURL(/date=2026-1[01]-\d\d/);
  await expect(quote(page)).toContainText('a partir de 30 dias');
  await expect(page.getByRole('complementary').getByRole('heading', { level: 2 })).toHaveText('Regulamento · versão 2 · FICTÍCIO');
});

test('moving inside the same version updates the date without reloading', async ({ page }) => {
  await page.goto('/?date=2026-10-15');
  await page.evaluate(() => Object.assign(window, { marker: true }));
  await ruler(page).focus();
  await ruler(page).press('ArrowRight');
  await expect(page).toHaveURL(/date=2026-11-15/);
  await expect(page.locator('output')).toHaveText('15/11/2026');
  expect(await page.evaluate(() => 'marker' in window)).toBe(true);
});

test('arrow keys move by month and reach the next rule, which is valid only from 2027-01-01', async ({ page }) => {
  await page.goto('/?date=2026-12-31');
  await expect(page.getByRole('article')).toContainText('Nesta base, outra versão passa a valer em 01/01/2027.');
  await ruler(page).focus();
  await ruler(page).press('ArrowRight');
  await expect(page).toHaveURL(/date=2027-01-31/);
  await expect(quote(page)).toContainText('a partir de 15 dias');
  await expect(ruler(page)).toHaveAttribute('aria-valuetext', '31/01/2027, versão 3 do regulamento');
});

test.describe('narrow screen', () => {
  test.use({ viewport: { width: 360, height: 760 } });

  test('version chips and the date field replace the slider', async ({ page }) => {
    await page.goto('/?date=2026-09-15');
    await expect(ruler(page)).toBeHidden();
    await page.getByRole('link', { name: 'Versão 2: Passa a valer depois' }).click();
    await expect(page).toHaveURL(/date=2026-10-01/);
    await expect(quote(page)).toContainText('a partir de 30 dias');
    await page.getByLabel('Escolher data').fill('2026-08-10');
    await page.getByRole('button', { name: 'Ver' }).click();
    await expect(quote(page)).toContainText('a partir de 60 dias');
  });
});

test('labels every version relative to the chosen date, not to today', async ({ page }) => {
  await page.goto('/?date=2026-09-15');
  const bands = page.locator('.ruler-band-name');
  await expect(bands).toHaveText(['Versão 1: Vale nesta data', 'Versão 2: Passa a valer depois', 'Versão 3: Passa a valer depois']);
  await page.goto('/?date=2027-02-01');
  await expect(bands).toHaveText(['Versão 1: Valia antes', 'Versão 2: Valia antes', 'Versão 3: Vale nesta data']);
});

test('a date outside the base is brought to the nearest end for the card and the ruler alike', async ({ page }) => {
  await page.goto('/?date=2030-01-01');
  await expect(page.locator('output')).toHaveText('31/03/2027');
  await expect(quote(page)).toContainText('a partir de 15 dias');
  await page.goto('/?date=2025-06-01');
  await expect(page.locator('output')).toHaveText('01/01/2026');
  await expect(quote(page)).toContainText('a partir de 60 dias');
});

test('the link to the next version moves the date there', async ({ page }) => {
  await page.goto('/?date=2026-10-28');
  await page.getByRole('link', { name: 'Ver essa versão' }).click();
  await expect(page).toHaveURL(/date=2027-01-01/);
  await expect(quote(page)).toContainText('a partir de 15 dias');
});

test('band widths follow the number of days, so the marker sits inside the band of its date', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 800 });
  for (const date of ['2026-09-30', '2026-10-01', '2026-12-31', '2027-01-01']) {
    await page.goto(`/?date=${date}`);
    const slider = (await ruler(page).boundingBox())!;
    const value = Number(await ruler(page).inputValue());
    const max = Number(await ruler(page).getAttribute('max'));
    const x = slider.x + (value / max) * slider.width;
    const current = (await page.locator('.ruler-band.current').boundingBox())!;
    expect(x, date).toBeGreaterThanOrEqual(current.x - 1);
    expect(x, date).toBeLessThanOrEqual(current.x + current.width + 1);
  }
});
