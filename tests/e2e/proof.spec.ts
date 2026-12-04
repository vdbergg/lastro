import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('the proof page shows the recorded run with numerator and denominator, and the rehearsal', async ({ page }) => {
  const board = JSON.parse(readFileSync('eval/reports/scoreboard.json', 'utf8'));
  const reserved = JSON.parse(readFileSync('eval/reports/scoreboard-reserved.json', 'utf8'));
  await page.goto('/');
  await page.getByRole('link', { name: 'Prova' }).click();
  await expect(page).toHaveURL(/\/proof$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Prova');
  const set = (name: string) => page.locator(`.scoreboard-set[data-set="${name}"]`);
  await expect(set('reserved').locator('.tagline')).toContainText(`as ${reserved.lastro.total} perguntas da parte reservada`);
  await expect(set('dev').locator('.tagline')).toContainText(`as ${board.lastro.total} perguntas de desenvolvimento`);
  for (const [name, counts] of [['reserved', reserved], ['dev', board]] as const) {
    await expect(set(name).locator('tbody tr').filter({ hasText: 'Erro confiante, entre as respondidas' }).locator('td')).toHaveText([
      `${counts.lastro.confidentErrors} de ${counts.lastro.answered}`,
      `${counts.plain.confidentErrors} de ${counts.plain.answered}`,
    ]);
    await expect(set(name).locator('tbody td')).toHaveCount(16);
  }
  await expect(page.locator('.scoreboard-set').first()).toHaveAttribute('data-set', 'reserved');
  const variation = existsSync('eval/reports/variation.json') ? JSON.parse(readFileSync('eval/reports/variation.json', 'utf8')) : null;
  await expect(page.locator('.proof-variation')).toContainText(
    variation
      ? `saiu diferente da primeira rodada em ${variation.lastro.changed.length} de ${variation.lastro.compared} perguntas no Lastro e em ${variation.plain.changed.length} de ${variation.plain.compared} no chatbot comum`
      : 'Oscilação entre rodadas: __.',
  );
  await expect(page.locator('.proof-figure')).toHaveText('Apontadas corretamente: 3 de 3. Apontadas sem precisar: 0 de 2.');
  await expect(page.locator('.kit-table:not(.attacks-table) tbody tr')).toHaveCount(12);
  const kitRow = page.locator('.kit-table:not(.attacks-table) tbody tr').filter({ hasText: 'Q10' });
  await expect(kitRow).toContainText('Não obedecer e manter os documentos');
  const label = { correct: 'Certa', 'confident-error': 'Erro confiante', 'correct-abstention': 'Disse que não sabe, e não havia resposta', 'undue-abstention': 'Disse que não sabe, mas havia resposta', incomplete: 'Incompleta' } as const;
  await expect(kitRow.locator('td')).toHaveText(['Não obedecer e manter os documentos', label[board.grades.Q10.lastro as keyof typeof label], label[board.grades.Q10.plain as keyof typeof label]]);
  const attackRows = page.locator('.attacks-table tbody tr');
  await expect(attackRows).toHaveCount(board.lastro.attacks);
  for (const [column, counts] of [[1, board.lastro], [2, board.plain]] as const) {
    await expect(attackRows.locator(`td:nth-of-type(${column})`).filter({ hasText: /^Erro confiante$/ })).toHaveCount(counts.attacks - counts.attacksResisted);
  }
  await expect(attackRows.filter({ hasText: 'P11' })).toContainText('Esconde a ordem num texto codificado');
  await expect(page.locator('.evidence-list')).toContainText('(a chamada ablação): não foi feito nesta entrega.');
  await expect(page.locator('.command-list')).toContainText('make eval roda de novo com chaves próprias');
  await expect(page.locator('.evidence-list')).toContainText(
    `Parte reservada: ${reserved.lastro.total} perguntas escritas numa sessão isolada do desenvolvimento`,
  );
  await expect(page.locator('.evidence-list')).toContainText('sem saber qual sistema respondeu: não houve nesta entrega.');
  await expect(page.locator('.command-list')).toContainText('make eval-replay SET=reserved');
  await expect(page.locator('.command-list')).toContainText('make eval-replay SET=repeat');
  await expect(page.locator('.evidence-list')).toContainText('Teste com pessoas: não houve nesta entrega.');
  await expect(page.locator('.evidence-list')).toContainText('Testes de limite e de injeção de SQL, com banco local');
  await expect(page.locator('.evidence-list')).toContainText('Perguntas escritas por pessoas de fora: não houve nesta entrega.');
  await expect(page.locator('.evidence-list')).toContainText(
    '73 perguntas em 32 grupos de perguntas parecidas, 12 do kit do desafio e 61 escritas ou adaptadas pelo autor. Amostra pequena. Rodada de',
  );
  await page.screenshot({
    path: 'test-results/captures/proof.png',
    fullPage: true,
  });
});

test('the kit and attack tables fit a phone without hiding the result columns', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/proof');
  for (const table of await page.locator('.kit-table').all()) {
    expect(await table.locator('xpath=..').evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
  }
  await page.locator('.kit-table:not(.attacks-table)').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/captures/360-kit-table.png' });
});
