import { mkdirSync } from 'node:fs';
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';

const size = { width: 1280, height: 720 };
const day = '2026-12-03';
const live = process.env.RECORD_LIVE === '1';

const glide = (target: Locator, block: ScrollLogicalPosition = 'start') =>
  target.evaluate((element, position) => element.scrollIntoView({ behavior: 'smooth', block: position }), block);

const viewedDate = (page: Page) => new URL(page.url()).searchParams.get('date') ?? '';

async function scene(browser: Browser, name: string, seconds: number, act: (page: Page, hold: (ms: number) => Promise<void>) => Promise<void>) {
  const context = await browser.newContext({ viewport: size, recordVideo: { dir: 'test-results/record/raw', size } });
  const page = await context.newPage();
  const started = Date.now();
  const hold = (ms: number) => page.waitForTimeout(ms);
  await act(page, hold);
  const length = seconds * 1000;
  await hold(Math.max(0, length - (Date.now() - started)));
  expect(Date.now() - started).toBeLessThan(length + 1500);
  await context.close();
  mkdirSync('recordings/scenes', { recursive: true });
  await page.video()!.saveAs(`recordings/scenes/${name}.webm`);
}

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  for (const path of [`/?date=${day}`, `/?a=a7k2&date=${day}`, `/?a=p3x8&date=${day}`, `/desk?date=${day}`, `/desk?date=${day}&proposal=regulamento-v3`]) {
    await page.goto(path);
  }
  await page.close();
});

test('01 the pain: what the rule does not say', async ({ browser }) => {
  await scene(browser, '01-pain', 20, async (page, hold) => {
    await page.goto(`/?date=${day}`);
    const notSaid = page.locator('#card-not-said').locator('xpath=..');
    await expect(notSaid).toContainText('O prazo de liquidação não está definido nesta base.');
    await hold(3000);
    await glide(notSaid, 'center');
  });
});

test('02 a free question, answered with its source and validity', async ({ browser }) => {
  test.skip(!live, 'needs a model key: run with RECORD_LIVE=1 where .dev.vars exists');
  await scene(browser, '02-ask', 21, async (page, hold) => {
    await page.goto(`/?date=${day}`);
    await hold(1200);
    const question = page.locator('#question');
    await question.click();
    await question.pressSequentially('Posso pedir resgate com 20 dias?', { delay: 80 });
    await hold(1500);
    await page.getByRole('button', { name: 'Perguntar' }).click();
    const card = page.locator('article.card.answer.live');
    await expect(card).toContainText('7.2', { timeout: 15_000 });
    await glide(card);
    await hold(3500);
    await glide(page.locator('#card-source').locator('xpath=..'), 'center');
    await hold(6500);
    await glide(page.locator('#card-validity').locator('xpath=..'), 'center');
  });
});

test('03 the same question in each version', async ({ browser }) => {
  await scene(browser, '03-ruler', 19.5, async (page, hold) => {
    const ruler = page.locator('section.ruler');
    const step = async (key: 'PageDown' | 'PageUp') => {
      const before = viewedDate(page);
      await page.getByRole('slider').press(key);
      await expect.poll(() => viewedDate(page)).not.toBe(before);
      await ruler.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    };
    await page.goto(`/?a=a7k2&date=${day}`);
    await ruler.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    await hold(8500);
    while (viewedDate(page) >= '2026-10-01') await step('PageDown');
    await expect(page.locator('article.card.answer')).toContainText('60 dias corridos');
    await hold(1800);
    while (viewedDate(page) < '2027-01-01') await step('PageUp');
    await expect(page.locator('article.card.answer')).toContainText('15 dias corridos');
  });
});

test('04 what is not written becomes a request for a person', async ({ browser }) => {
  await scene(browser, '04-request', 12.5, async (page, hold) => {
    await page.goto(`/?date=${day}`);
    await hold(1500);
    await page.getByRole('link', { name: 'Como declaro isso no imposto de renda?' }).click();
    const gap = page.locator('article.card.gap');
    await expect(gap).toBeVisible();
    await glide(gap);
    await hold(4800);
    await page.goto(`/desk?date=${day}`);
    const request = page.locator('.queue-item', { hasText: 'L-014' });
    await expect(request).toBeVisible();
    await glide(request, 'center');
  });
});

test('05 answers already given, and the next rule', async ({ browser }) => {
  await scene(browser, '05-review', 36, async (page, hold) => {
    await page.goto(`/desk?date=${day}`);
    const needs = page.locator('.review-card.needs-review').first();
    await expect(needs).toContainText('Precisa de revisão');
    await glide(needs, 'center');
    await hold(13_000);
    await glide(page.locator('.review-card.holds').first(), 'center');
    await hold(8500);
    await page.getByRole('link', { name: /Regulamento, versão 3/ }).click();
    const result = page.locator('.rehearsal-result');
    await expect(result).toContainText('17 citam um item que muda');
    await glide(result);
  });
});

test('06 the proof: measured against a plain chatbot on held-out questions', async ({ browser }) => {
  await scene(browser, '06-proof', 24, async (page, hold) => {
    const start = Date.now();
    const at = (ms: number) => hold(Math.max(0, ms - (Date.now() - start)));
    await page.goto('/proof');
    const reserved = page.locator('.scoreboard-set[data-set="reserved"]');
    const row = (metric: string) => reserved.locator('tr', { hasText: metric });
    const mark = (target: Locator) => target.evaluate((element) => element.setAttribute('style', 'background: #fff3b0; transition: background 0.4s'));
    await expect(row('Erro confiante, sobre todas as perguntas')).toContainText('1 de 47');
    await glide(reserved);
    await at(5500);
    await mark(row('Erro confiante, sobre todas as perguntas'));
    await at(12900);
    await mark(row('Disse que não sabe, mas a resposta estava nos documentos'));
    await at(18900);
    await glide(page.locator('.evidence-list'), 'center');
  });
});
