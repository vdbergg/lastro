import { describe, expect, it } from 'vitest';
import ptBR from '../../src/web/i18n/pt-BR.json';
import en from '../../src/web/i18n/en.json';
import { otherLocale, resolveLocale, translator } from '../../src/web/i18n';

describe('i18n', () => {
  it('has the same keys in every locale', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ptBR).sort());
  });

  it('falls back to Portuguese for unknown locales', () => {
    expect(resolveLocale('fr')).toBe('pt-BR');
    expect(resolveLocale(null)).toBe('pt-BR');
    expect(resolveLocale('en')).toBe('en');
  });

  it('switches between the two locales', () => {
    expect(otherLocale('pt-BR')).toBe('en');
    expect(translator('en')('app.name')).toBe('Lastro');
  });
});

describe('messages with values', () => {
  it('fills named values and formats dates per locale', async () => {
    const { formatDate } = await import('../../src/web/i18n');
    expect(translator('pt-BR')('card.citation', { document: 'Regulamento', version: 2, item: '7.2' })).toBe('Regulamento, versão 2, item 7.2');
    expect(formatDate('pt-BR', '2026-10-01')).toBe('01/10/2026');
    expect(formatDate('en', '2026-10-01')).toBe('Oct 1, 2026');
  });
});
