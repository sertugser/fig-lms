import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../theme/theme-context';
import { AppearanceControls } from './appearance-controls';

describe('the appearance choices', () => {
  beforeAll(() => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('offers the colour and light or dark, but no design style', () => {
    const html = renderToStaticMarkup(createElement(ThemeProvider, null, createElement(AppearanceControls)));
    expect([...html.matchAll(/<legend[^>]*>([^<]+)</g)].map((found) => found[1])).toEqual(['Colour theme', 'Light or dark']);
  });
});
