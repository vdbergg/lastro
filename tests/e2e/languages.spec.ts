import { expect, test, type Page } from '@playwright/test';

const views = [
  { name: 'answer', path: '/?a=q9m4&date=2026-11-10' },
  { name: 'no-answer', path: '/?a=p3x8&date=2026-10-28' },
  { name: 'example', path: '/?date=2026-10-28' },
  { name: 'no-closest', path: '/?a=q9m4&date=2026-09-10' },
  { name: 'unknown', path: '/?unknown=1' },
  { name: 'documents', path: '/documents?date=2026-11-29' },
  { name: 'proof', path: '/proof' },
  { name: 'desk', path: '/desk?date=2026-10-28' },
  { name: 'rehearsal', path: '/desk?date=2026-11-30&proposal=regulamento-v3' },
  { name: 'case-file', path: '/desk/requests/L-015?date=2026-11-30' },
];

const otherLanguage = {
  en: /[ãõçâêôáéíóú]|\b(não|você|regra|documentos?|resgate|para|com|pergunta|versão)\b/i,
  'pt-BR': /\b(the|and|of|you|your|with|this|rule|document|answer|version)\b/i,
};

async function ownText(page: Page, locale: string): Promise<string[]> {
  return page.evaluate((locale) => {
    const texts: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!;
      if (parent.closest('script, style')) continue;
      if (parent.closest('[lang]')?.getAttribute('lang') !== locale) continue;
      const text = node.textContent!.trim();
      if (text) texts.push(text);
    }
    for (const element of document.querySelectorAll('[aria-label], [placeholder], [title]')) {
      if (element.closest('[lang]')?.getAttribute('lang') !== locale) continue;
      for (const name of ['aria-label', 'placeholder', 'title']) {
        const value = element.getAttribute(name);
        if (value) texts.push(value);
      }
    }
    return texts;
  }, locale);
}

for (const locale of ['pt-BR', 'en'] as const) {
  for (const view of views) {
    test(`${view.name} in ${locale} shows no text in the other language and fits 360 px`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 780 });
      const url = locale === 'en' ? `${view.path}${view.path.includes('?') ? '&' : '?'}lang=en` : view.path;
      await page.goto(url);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      const leaks = (await ownText(page, locale)).filter((text) => otherLanguage[locale].test(text));
      expect(leaks).toEqual([]);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBe(0);
      await page.screenshot({ path: `test-results/captures/360-${locale}-${view.name}.png`, fullPage: true });
    });
  }
}
