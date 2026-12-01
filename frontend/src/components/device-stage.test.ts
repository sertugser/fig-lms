import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Film } from './device-stage';

const html = renderToStaticMarkup(createElement(Film, { name: 'coral' }));
const css = readFileSync(new URL('../styles/stage.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

describe('the video on the login stage', () => {
  it('plays the theme video silently, over and over', () => {
    expect(html).toContain('src="/showcase/coral.mp4"');
    for (const setting of ['muted', 'loop', 'playsInline']) expect(html.toLowerCase()).toContain(`${setting.toLowerCase()}=""`);
  });

  it('offers no way to stop it', () => {
    expect(html).not.toMatch(/<button|controls=/);
    expect(css).toMatch(/\.stage-media video \{\s*pointer-events: none;\s*\}/);
  });
});
