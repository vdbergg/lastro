import { expect, test, type Page } from '@playwright/test';

const quote = (page: Page) => page.getByRole('article').getByRole('blockquote').first();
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

const thumbAt = async (page: Page, index: number) => {
  const box = (await ruler(page).boundingBox())!;
  const max = Number(await ruler(page).getAttribute('max'));
  const thumb = 20;
  return { x: box.x + thumb / 2 + (index / max) * (box.width - thumb), y: box.y + box.height / 2 };
};

const drag = async (page: Page, from: number, to: number) => {
  const start = await thumbAt(page, from);
  const end = await thumbAt(page, to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
};

test('pointer: dragging from September into October changes version, card and document', async ({ page }) => {
  await page.goto('/?date=2026-09-15');
  await drag(page, 257, 300);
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
  await expect(page.getByRole('article')).toContainText('Regulamento: a versão 3 vale a partir de 01/01/2027.');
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
    await page.getByText('Escolher outra data').click();
    await page.getByLabel('Escolher data').fill('2026-08-10');
    await page.getByRole('button', { name: 'Ver' }).click();
    await expect(quote(page)).toContainText('a partir de 60 dias');
  });
});

test('labels every version relative to the chosen date, not to today', async ({ page }) => {
  await page.goto('/?date=2026-09-15');
  const bands = page.locator('.ruler-band');
  await expect(bands.nth(0)).toHaveClass(/current/);
  await expect(bands.nth(1)).toHaveClass(/after/);
  await page.goto('/?date=2027-02-01');
  await expect(bands.nth(0)).toHaveClass(/before/);
  await expect(bands.nth(2)).toHaveClass(/current/);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.getByRole('link', { name: /Versão 1: Valia antes/ })).toBeVisible();
});

test('a date outside the base is brought to the nearest end for the card and the ruler alike', async ({ page }) => {
  await page.goto('/?date=2030-01-01');
  await expect(page.locator('output')).toHaveText('31/03/2027');
  await expect(quote(page)).toContainText('a partir de 15 dias');
  await page.goto('/?date=2025-06-01');
  await expect(page.locator('output')).toHaveText('01/01/2026');
  await expect(quote(page)).toContainText('a partir de 60 dias');
});

test('the ruler stays above the answer at every width', async ({ page }) => {
  for (const width of [1440, 1000, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/?date=2026-10-28');
    const ruler = (await page.locator('.ruler').boundingBox())!;
    const card = (await page.getByRole('article').boundingBox())!;
    expect(ruler.y + ruler.height, `${width}`).toBeLessThanOrEqual(card.y);
  }
});

test('band widths follow the number of days, so the marker sits inside the band of its date', async ({ page }) => {
  for (const date of ['2026-09-30', '2026-10-01', '2026-12-31', '2027-01-01']) {
    await page.goto(`/?date=${date}`);
    const { x } = await thumbAt(page, Number(await ruler(page).inputValue()));
    const current = (await page.locator('.ruler-band.current').boundingBox())!;
    expect(x, date).toBeGreaterThanOrEqual(current.x - 2);
    expect(x, date).toBeLessThanOrEqual(current.x + current.width + 2);
  }
});

test('a drag released near a switch snaps to the switch, on the side it was released', async ({ page }) => {
  await page.goto('/?date=2026-09-15');
  await drag(page, 257, 271);
  await expect(page).toHaveURL(/date=2026-09-30/);
  await page.goto('/?date=2026-10-28');
  await drag(page, 300, 275);
  await expect(page).toHaveURL(/date=2026-10-01/);
});
