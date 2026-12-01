import { describe, expect, it } from 'vitest';
import {
  COURSE_SEEDS,
  PRESETS,
  buildTheme,
  contrast,
  hexToOklch,
  mix,
  oklchToHex,
  resolveVars,
  themeCss,
  type Mode,
} from './color';

const MODES: Mode[] = ['light', 'dark'];
const HOSTILE = ['#ffee00', '#ffffff', '#000000', '#00ff88', '#ff00ff', '#808080', '#3b82f6', '#fde2e4'];
const SEEDS = [...PRESETS.map((p) => p.seed), ...HOSTILE];

const TEXT_PAIRS: [string, string[]][] = [
  ['text', ['bg', 'surface', 'surface-sunken', 'surface-raised', 'primary-soft', 'success-soft', 'warning-soft', 'danger-soft']],
  ['muted', ['bg', 'surface', 'surface-sunken', 'surface-raised', 'primary-soft']],
  ['link', ['bg', 'surface', 'surface-sunken', 'surface-raised']],
  ['on-primary', ['primary', 'primary-hover']],
  ['on-primary-soft', ['primary-soft', 'surface']],
  ['success', ['success-soft', 'surface', 'bg']],
  ['warning', ['warning-soft', 'surface', 'bg']],
  ['danger', ['danger-soft', 'surface', 'bg', 'surface-sunken']],
  ['pass', ['surface', 'success-soft']],
  ['fail', ['surface', 'danger-soft']],
];
const UI_PAIRS: [string, string[]][] = [
  ['border-strong', ['surface', 'bg', 'surface-raised']],
  ['focus', ['bg', 'surface', 'surface-sunken']],
  ['primary', ['bg', 'surface']],
];

describe('colour maths', () => {
  it('goes from hex to OKLCH and back', () => {
    for (const hex of ['#c2410c', '#1d62c9', '#ffffff', '#000000', '#6a5a52']) {
      const { l, c, h } = hexToOklch(hex);
      expect(oklchToHex(l, c, h)).toBe(hex);
    }
  });

  it('lowers the chroma of a colour the screen cannot show instead of clipping its hue', () => {
    const hex = oklchToHex(0.9, 0.4, 150);
    expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(Math.abs(hexToOklch(hex).h - 150)).toBeLessThan(2);
  });

  it('measures WCAG contrast', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
  });
});

describe('buildTheme', () => {
  it('keeps the coral the user chose as the light primary of the default theme', () => {
    expect(resolveVars(buildTheme('#c2410c'), 'light')['--color-primary']).toBe('#c2410c');
  });

  it('gives eleven palette steps from light to dark', () => {
    const { palette } = buildTheme('#1d62c9');
    const lightness = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((s) => hexToOklch(palette[`--p-${s}`]).l);
    expect(lightness).toEqual([...lightness].sort((a, b) => b - a));
  });

  it('defines the same semantic tokens in both modes', () => {
    const theme = buildTheme('#c42760');
    expect(Object.keys(theme.dark).sort()).toEqual(Object.keys(theme.light).sort());
  });

  describe.each(SEEDS)('seed %s', (seed) => {
    describe.each(MODES)('%s mode', (mode) => {
      const vars = resolveVars(buildTheme(seed), mode);
      const value = (name: string) => {
        const found = vars[name];
        expect(found, name).toBeDefined();
        return found;
      };

      it('keeps text at 4.5:1 or better', () => {
        for (const [text, grounds] of TEXT_PAIRS)
          for (const ground of grounds)
            expect(contrast(value(`--color-${text}`), value(`--color-${ground}`)), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      });

      it('keeps controls and focus at 3:1 or better', () => {
        for (const [mark, grounds] of UI_PAIRS)
          for (const ground of grounds)
            expect(contrast(value(`--color-${mark}`), value(`--color-${ground}`)), `${mark} on ${ground}`).toBeGreaterThanOrEqual(3);
      });

      it('keeps every course colour readable', () => {
        COURSE_SEEDS.forEach((_, n) => {
          const course = value(`--course-${n}`);
          for (const ground of [`--course-${n}-soft`, '--color-surface', '--color-bg', '--color-surface-sunken'])
            expect(contrast(course, value(ground)), `course ${n} on ${ground}`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(value(`--course-${n}-on`), course), `on course ${n}`).toBeGreaterThanOrEqual(4.5);
          for (const text of ['--color-text', '--color-muted'])
            expect(contrast(value(text), value(`--course-${n}-soft`)), `${text} on course ${n} tint`).toBeGreaterThanOrEqual(4.5);
        });
      });

      it('keeps text on glass readable over anything behind it', () => {
        const glass = value('--color-glass');
        const surface = glass.slice(0, 7);
        const alpha = parseInt(glass.slice(7), 16) / 255;
        expect(alpha).toBeLessThan(1);
        for (const behind of ['#000000', '#ffffff'])
          for (const text of ['--color-text', '--color-muted'])
            expect(contrast(value(text), mix(surface, behind, alpha)), `${text} over ${behind}`).toBeGreaterThanOrEqual(4.5);
      });
    });
  });

  it('keeps each course on its own hue in every theme', () => {
    for (const mode of MODES) {
      const hues = PRESETS.map((p) => {
        const vars = resolveVars(buildTheme(p.seed, p.courseChroma), mode);
        return COURSE_SEEDS.map((_, n) => hexToOklch(vars[`--course-${n}`]).h);
      });
      for (const theme of hues)
        theme.forEach((h, n) => expect(Math.abs(h - hues[0][n]), `course ${n} in ${mode}`).toBeLessThan(4));
    }
  });
});

describe('palettes.css', () => {
  it('is what the generator writes, so the first paint and the app agree', async () => {
    await expect(themeCss()).toMatchFileSnapshot('./palettes.css');
  });
});
