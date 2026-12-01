import { mkdirSync } from 'node:fs';
import { expect, test, type Locator } from '@playwright/test';

const LENGTH_MS = 30_000;
const size = { width: 1280, height: 720 };

const glide = (target: Locator, block: ScrollLogicalPosition = 'start') =>
  target.evaluate((element, position) => element.scrollIntoView({ behavior: 'smooth', block: position }), block);

test('kit case: when can I ask versus when do I receive, then an answer already given', async ({ browser }) => {
  const context = await browser.newContext({ viewport: size, recordVideo: { dir: 'test-results/record/raw', size } });
  const page = await context.newPage();
  const started = Date.now();
  const hold = (ms: number) => page.waitForTimeout(ms);
  const card = page.getByRole('article');

  await page.goto('/?date=2026-10-28');
  await hold(1000);
  const question = page.getByRole('textbox').first();
  await question.click();
  await question.pressSequentially('Posso pedir o resgate 20 dias depois de investir?', { delay: 40 });
  await page.getByRole('button', { name: 'Perguntar' }).click();
  await expect(card).toContainText('30 dias corridos');
  await hold(800);
  await glide(card);
  await hold(3500);

  const notSaid = page.locator('#card-not-said').locator('xpath=..');
  await expect(notSaid).toContainText('O prazo de liquidação não está definido nesta base.');
  await glide(notSaid, 'center');
  await hold(3500);

  const ruler = page.getByRole('slider');
  await glide(ruler, 'center');
  await hold(1000);
  const viewedDate = () => new URL(page.url()).searchParams.get('date') ?? '';
  for (let presses = 0; viewedDate() >= '2026-10-01' && presses < 4; presses += 1) {
    const before = viewedDate();
    await ruler.press('PageDown');
    await expect.poll(viewedDate).not.toBe(before);
  }
  await expect(card).toContainText('60 dias corridos');
  await hold(1200);
  await glide(card);
  await hold(3000);

  await page.goto('/desk?date=2026-10-28');
  await expect(page.locator('.review-card.needs-review')).toContainText('Precisa de revisão');
  await hold(2500);
  await glide(page.locator('.review-card.needs-review .review-status'), 'center');
  await hold(Math.max(1500, LENGTH_MS - (Date.now() - started) - 2500));
  await glide(page.locator('.review-card.holds'), 'center');
  await hold(2500);

  expect(Date.now() - started).toBeLessThan(LENGTH_MS + 1000);
  await context.close();
  mkdirSync('recordings', { recursive: true });
  await page.video()!.saveAs('recordings/kit-case.webm');
});
