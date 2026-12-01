import { existsSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Logo } from './logo';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const html = renderToStaticMarkup(createElement(Logo));
const styles = ['./styles/base.css', './styles/shell.css'].map(read).join('\n');

describe('the logo', () => {
  it('has one picture for light pages and one for dark pages', () => {
    for (const [look, file] of [
      ['on-light', 'moodle-logo.webp'],
      ['on-dark', 'moodle-logo-dark.webp'],
    ]) {
      expect(html).toContain(`<img class="logo ${look}" src="/${file}" alt="Moodle"`);
      expect(existsSync(new URL(`../public/${file}`, import.meta.url)), file).toBe(true);
    }
  });

  it('shows only the picture that suits the page', () => {
    expect(styles).toMatch(/\.logo\.on-dark,\n\[data-mode='dark'\] \.logo\.on-light \{\n  display: none;\n\}/);
    expect(styles).toMatch(/\[data-mode='dark'\] \.logo\.on-dark \{\n  display: block;\n\}/);
  });

  it('sits straight on the page, with no plate behind it', () => {
    expect(styles).not.toContain('logo-plate');
    expect(styles).not.toMatch(/\.logo[^{]*\{[^}]*background/);
  });
});
