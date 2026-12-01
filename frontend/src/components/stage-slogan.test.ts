import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StageSlogan } from './stage-slogan';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const html = renderToStaticMarkup(createElement(StageSlogan));
const css = read('../styles/stage.css');
const tokens = read('../theme/tokens.css');
const order = [...html.matchAll(/data-word="(\d+)"/g)].map((found) => Number(found[1]));

describe('the slogan above the login video', () => {
  it('reads as one sentence in the heading that names the stage', () => {
    expect(html).toMatch(/^<h2 id="stage-title"/);
    expect(html.replace(/<[^>]+>/g, '')).toBe('Your campus, in your colour.');
  });

  it('brings its words in one after another', () => {
    expect(order).toEqual([0, 1, 2, 3, 4]);
    for (const word of order.slice(1)) expect(css).toContain(`[data-word='${word}'] {\n  --word: ${word};\n}`);
    expect(css).toContain('calc(var(--dur-hero-lead) + var(--word, 0) * var(--dur-hero-step))');
  });

  it('only fades, all at once, when motion is reduced', () => {
    const calm = tokens.slice(tokens.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const setting of ['--hero-rise: 0px;', '--hero-blur: 0px;', '--dur-hero-step: 0ms;']) expect(calm).toContain(setting);
  });
});
