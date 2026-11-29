import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const VISIBLE_ATTRIBUTES = new Set(['aria-label', 'placeholder', 'title', 'alt', 'value', 'label']);
const RAW_ELEMENTS = new Set(['script', 'style']);
const JSX_BEFORE = new Set(['(', '?', ':', ',', '&', '|', '=', '>', '[', '{', '']);
const hasWords = (text: string) => /\p{L}/u.test(text.replace(/&#?\w+;/g, ''));

export function hardcodedText(source: string): string[] {
  const body = source.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/<!--[\s\S]*?-->/g, '');
  const found: string[] = [];
  let i = 0;

  const skipQuoted = (quote: string) => {
    for (i++; i < body.length && body[i] !== quote; i++) if (body[i] === '\\') i++;
    i++;
  };

  const expression = () => {
    let depth = 0;
    let previous = '';
    for (i++; i < body.length; ) {
      const char = body[i];
      if (char === '/' && (body[i + 1] === '*' || body[i + 1] === '/')) {
        const end = body[i + 1] === '*' ? body.indexOf('*/', i + 2) + 2 : body.indexOf('\n', i);
        i = end <= i ? body.length : end;
      } else if (char === '"' || char === "'" || char === '`') {
        skipQuoted(char);
        previous = 'x';
      } else if (char === '{') {
        depth++;
        previous = char;
        i++;
      } else if (char === '}') {
        if (depth === 0) {
          i++;
          return;
        }
        depth--;
        previous = char;
        i++;
      } else if (char === '<' && /[A-Za-z>]/.test(body[i + 1] ?? '') && JSX_BEFORE.has(previous)) {
        element();
        previous = ')';
      } else {
        if (!/\s/.test(char)) previous = /[\w$.]/.test(char) ? 'x' : char;
        i++;
      }
    }
  };

  const tag = (): { name: string; closing: boolean; selfClosing: boolean } => {
    const closing = body[i + 1] === '/';
    i += closing ? 2 : 1;
    const name = body.slice(i).match(/^[\w.:-]*/)![0];
    i += name.length;
    while (i < body.length && body[i] !== '>') {
      const attribute = body.slice(i).match(/^\s*([\w:@.-]+)\s*=\s*/);
      if (attribute) {
        i += attribute[0].length;
        if (body[i] === '"' || body[i] === "'") {
          const start = i + 1;
          skipQuoted(body[i]);
          const value = body.slice(start, i - 1);
          if (VISIBLE_ATTRIBUTES.has(attribute[1]) && hasWords(value)) found.push(`${attribute[1]}="${value}"`);
        } else if (body[i] === '{') {
          expression();
        }
      } else if (body[i] === '{') {
        expression();
      } else {
        i++;
      }
    }
    const selfClosing = body[i - 1] === '/';
    i++;
    return { name, closing, selfClosing };
  };

  const children = (until: string | null) => {
    let text = '';
    const flush = () => {
      if (hasWords(text)) found.push(text.trim());
      text = '';
    };
    while (i < body.length) {
      if (body[i] === '<') {
        flush();
        if (body[i + 1] === '/') {
          const closed = tag();
          if (until !== null && closed.name === until) return;
        } else {
          element();
        }
      } else if (body[i] === '{') {
        flush();
        expression();
      } else {
        text += body[i++];
      }
    }
    flush();
  };

  function element() {
    const opened = tag();
    if (opened.closing || opened.selfClosing) return;
    if (RAW_ELEMENTS.has(opened.name)) {
      const end = body.indexOf(`</${opened.name}>`, i);
      i = end === -1 ? body.length : end + opened.name.length + 3;
      return;
    }
    children(opened.name);
  }

  children(null);
  return found;
}

const templates = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.astro'))
    .map((name) => join(dir, name));

describe('templates', () => {
  it('hold no user-facing text outside the language files (quoted strings inside expressions are not read)', () => {
    const files = templates('src/web');
    expect(files.length).toBeGreaterThan(5);
    const found = files.flatMap((file) => hardcodedText(readFileSync(file, 'utf8')).map((text) => `${file}: ${text}`));
    expect(found).toEqual([]);
  });
});

describe('hardcodedText', () => {
  it('finds text in markup, in visible attributes and inside branches and loops of expressions', () => {
    const source = `---
const items = [1, 2];
---
<h2>Sem resposta</h2>
<nav aria-label="Close menu"><button>{t('ask.submit')}</button></nav>
<input placeholder='Type here' />
{show && <p class="note">Nada por aqui</p>}
{items.map((item) => (
  <li>{item} items</li>
))}
{why ? <span>Because reasons</span> : null}
{/* it's a note */}<p>After a comment</p>`;
    expect(hardcodedText(source)).toEqual(['Sem resposta', 'aria-label="Close menu"', 'placeholder="Type here"', 'Nada por aqui', 'items', 'Because reasons', 'After a comment']);
  });

  it('ignores code, comparisons, arrow functions, scripts, styles, comments and non-visible attributes', () => {
    const source = `---
const title = 'Not rendered here';
---
<!-- a note for developers -->
<section class="card wide" id={\`item-\${number}\`} data-kind="answer">
  {count > 1 && total < 10 ? <b>{t('card.items', { count })}</b> : null}
  {list.map((entry) => <a href={entry.href}>{entry.label}</a>)}
  <span>·</span> {' '} <span>&times;</span>
  {/* it's a note */}
</section>
<script>const label = 'Copy link'; if (a < b) console.log('x');</script>
<style>.card::after { content: 'x'; }</style>`;
    expect(hardcodedText(source)).toEqual([]);
  });
});
