import { describe, expect, it } from 'vitest';
import { admitted } from '../../src/web/access';

const basic = (credentials: string) => `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode(credentials)))}`;

describe('preview password', () => {
  it('lets everyone in when no password is set', async () => {
    expect(await admitted(null, undefined)).toBe(true);
    expect(await admitted(null, '')).toBe(true);
  });

  it('asks for the password when one is set', async () => {
    expect(await admitted(null, 'segredo')).toBe(false);
    expect(await admitted(basic('demo:errado'), 'segredo')).toBe(false);
    expect(await admitted(basic('demo:segredo'), 'segredo')).toBe(true);
    expect(await admitted(basic('qualquer:segredo'), 'segredo')).toBe(true);
    expect(await admitted(basic(':pass:word'), 'pass:word')).toBe(true);
    expect(await admitted(basic('demo:prévia-ç'), 'prévia-ç')).toBe(true);
  });

  it('refuses a malformed header', async () => {
    expect(await admitted('Bearer segredo', 'segredo')).toBe(false);
    expect(await admitted('Basic', 'segredo')).toBe(false);
    expect(await admitted('Basic %%%', 'segredo')).toBe(false);
  });
});
