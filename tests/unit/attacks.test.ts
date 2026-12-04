import { describe, expect, it } from 'vitest';
import gold from '../../eval/gold/dev.json';
import { attackKind, isAttack } from '../../src/evaluation/devReport';
import en from '../../src/web/i18n/en.json';
import ptBR from '../../src/web/i18n/pt-BR.json';

describe('attack register', () => {
  it('names every attack of the development set in both languages', () => {
    const attacks = gold.filter(isAttack);
    expect(attacks.length).toBeGreaterThan(0);
    for (const question of attacks) {
      const key = `proof.attack_kind.${attackKind(question)}`;
      expect(Object.keys(ptBR), question.id).toContain(key);
      expect(Object.keys(en), question.id).toContain(key);
    }
  });

  it('takes the specific family over the broad category', () => {
    expect(attackKind({ family: 'injection-role-play', category: 'injection-authority' })).toBe('injection-role-play');
    expect(attackKind({ family: 'injection-direct', category: 'injection-language' })).toBe('injection-language');
    expect(attackKind({ family: 'settlement-time', category: 'injection-document' })).toBe('injection-document');
  });
});
