export type Mode = 'light' | 'dark';

export interface Preset {
  id: string;
  name: string;
  seed: string;
  courseChroma: number;
}

export const PRESETS: Preset[] = [
  { id: 'coral', name: 'Coral', seed: '#c2410c', courseChroma: 1 },
  { id: 'violet', name: 'Violet', seed: '#6b3fd4', courseChroma: 1 },
  { id: 'blue', name: 'Blue', seed: '#1d62c9', courseChroma: 1 },
  { id: 'green', name: 'Green', seed: '#1d7a4c', courseChroma: 0.95 },
  { id: 'rose', name: 'Rose', seed: '#c42760', courseChroma: 1 },
  { id: 'ink', name: 'Ink', seed: '#475066', courseChroma: 0.8 },
];

export const COURSE_SEEDS = ['#6a3fa8', '#1b5f9e', '#55690f', '#8e2f6b', '#0f6e6a', '#8f5200', '#b0274f', '#45586b'];

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
const NEUTRAL_STEPS = [0, 50, 100, 200, 300, 400, 500, 600, 700, 800, 850, 900, 950] as const;

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const toHex = (values: number[]) =>
  '#' +
  values
    .map((v) =>
      Math.round(Math.min(1, Math.max(0, v)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

export function hexToOklch(hex: string): Oklch {
  const [r, g, b] = channels(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.hypot(a, bb);
  const h = ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
  return { l: lightness, c, h };
}

function linearRgb(l: number, c: number, h: number): number[] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ];
}

const visible = (rgb: number[]) => rgb.every((v) => v >= -0.0001 && v <= 1.0001);

export function oklchToHex(l: number, c: number, h: number): string {
  let chroma = c;
  if (!visible(linearRgb(l, chroma, h))) {
    let low = 0;
    let high = c;
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2;
      if (visible(linearRgb(l, middle, h))) low = middle;
      else high = middle;
    }
    chroma = low;
  }
  return toHex(linearRgb(l, chroma, h).map((v) => fromLinear(Math.max(0, v))));
}

const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

export function mix(top: string, under: string, alpha: number): string {
  const base = channels(under);
  return toHex(channels(top).map((v, i) => v * alpha + base[i] * (1 - alpha)));
}

function tonalScale(seed: string): Record<number, string> {
  const { l, c, h } = hexToOklch(seed);
  const anchor = Math.min(0.6, Math.max(0.47, l));
  const lightness = [0.975, 0.945, 0.895, 0.825, 0.745, (anchor + 0.745) / 2, anchor, anchor - 0.075, anchor - 0.15, anchor - 0.215, anchor - 0.285];
  const chroma = [0.1, 0.2, 0.38, 0.6, 0.84, 0.97, 1, 0.92, 0.78, 0.62, 0.46];
  return Object.fromEntries(
    STEPS.map((step, i) => [step, step === 600 && anchor === l ? seed.toLowerCase() : oklchToHex(lightness[i], c * chroma[i], h)]),
  );
}

function neutralScale(seed: string): Record<number, string> {
  const { c, h } = hexToOklch(seed);
  const n = Math.min(c * 0.11, 0.018);
  const lightness = [1, 0.984, 0.958, 0.918, 0.86, 0.7, 0.585, 0.49, 0.4, 0.31, 0.265, 0.225, 0.175];
  const chroma = [0, 0.45, 0.8, 1, 1.15, 1.3, 1.35, 1.3, 1.2, 1.05, 1, 0.9, 0.8];
  return Object.fromEntries(NEUTRAL_STEPS.map((step, i) => [step, oklchToHex(lightness[i], n * chroma[i], h)]));
}

const STATUS_SEEDS = { success: '#1e7a3a', warning: '#946200', danger: '#c01c3c' };

export function statusPalette(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, seed] of Object.entries(STATUS_SEEDS)) {
    const scale = tonalScale(seed);
    for (const step of STEPS) out[`--${name}-${step}`] = scale[step];
  }
  return out;
}

export interface Theme {
  palette: Record<string, string>;
  light: Record<string, string>;
  dark: Record<string, string>;
}

type Palette = Record<string, string>;

const reference = (name: string) => `var(${name})`;
const lookup = (value: string, palette: Palette) => (value.startsWith('var(') ? palette[value.slice(4, -1)] : value);

function pick(palette: Palette, candidates: string[], grounds: string[], floor: number): string {
  const found = candidates.find((name) => grounds.every((ground) => contrast(palette[name], lookup(ground, palette)) >= floor));
  return reference(found ?? candidates[candidates.length - 1]);
}

const p = (...steps: number[]) => steps.map((s) => `--p-${s}`);
const n = (...steps: number[]) => steps.map((s) => `--n-${s}`);

function glass(surface: string, texts: string[]): string {
  let alpha = 0.72;
  const readable = () =>
    texts.every((text) => ['#000000', '#ffffff'].every((behind) => contrast(text, mix(surface, behind, alpha)) >= 4.55));
  while (alpha < 0.98 && !readable()) alpha += 0.01;
  return surface + toHex([alpha]).slice(1, 3);
}

function courses(mode: Mode, palette: Palette, tokens: Record<string, string>, chromaFactor: number) {
  const grounds = ['--color-surface', '--color-bg', '--color-surface-sunken'].map((name) => lookup(tokens[name], palette));
  const on = mode === 'light' ? '#ffffff' : palette['--n-950'];
  COURSE_SEEDS.forEach((seed, i) => {
    const { l, c, h } = hexToOklch(seed);
    const chroma = c * chromaFactor * (mode === 'light' ? 1 : 0.72);
    const soft = oklchToHex(mode === 'light' ? 0.95 : 0.285, (mode === 'light' ? 0.028 : 0.045) * chromaFactor, h);
    let lightness = mode === 'light' ? l : 0.8;
    let colour = oklchToHex(lightness, chroma, h);
    while ([...grounds, soft, on].some((ground) => contrast(colour, ground) < 4.55) && lightness > 0.1 && lightness < 0.97) {
      lightness += mode === 'light' ? -0.01 : 0.01;
      colour = oklchToHex(lightness, chroma, h);
    }
    tokens[`--course-${i}`] = colour;
    tokens[`--course-${i}-soft`] = soft;
    tokens[`--course-${i}-on`] = on;
  });
}

const SHADES = {
  light: {
    bg: '--n-50',
    surface: '--n-0',
    sunken: '--n-100',
    raised: '--n-0',
    primarySoft: '--p-100',
    text: '--n-900',
    muted: n(600, 700, 800),
    line: '--n-200',
    strongLine: n(500, 600, 700),
    primaries: p(600, 700, 800, 900, 950),
    onPrimary: '--n-0',
    onPrimarySoft: p(700, 800, 900, 950),
    statusSoft: 100,
    statusSteps: [600, 700, 800, 900],
    shadow: '--n-800',
    scrim: '66',
  },
  dark: {
    bg: '--n-950',
    surface: '--n-900',
    sunken: '--n-950',
    raised: '--n-850',
    primarySoft: '--p-900',
    text: '--n-100',
    muted: n(400, 300, 200),
    line: '--n-800',
    strongLine: n(500, 400, 300),
    primaries: p(400, 300, 200, 100),
    onPrimary: '--n-950',
    onPrimarySoft: p(200, 100, 50),
    statusSoft: 950,
    statusSteps: [300, 200, 100],
    shadow: '--n-950',
    scrim: '99',
  },
};

function semantic(mode: Mode, palette: Palette, courseChroma: number): Record<string, string> {
  const shade = SHADES[mode];
  const t: Record<string, string> = {};
  const set = (name: string, value: string) => {
    t[`--color-${name}`] = value;
  };
  const ref = (name: string) => reference(name);
  const value = (name: string) => lookup(t[`--color-${name}`], palette);

  set('bg', ref(shade.bg));
  set('surface', ref(shade.surface));
  set('surface-sunken', ref(shade.sunken));
  set('surface-raised', ref(shade.raised));
  const grounds = () => [t['--color-bg'], t['--color-surface'], t['--color-surface-sunken'], t['--color-surface-raised']];

  set('primary-soft', ref(shade.primarySoft));
  set('text', ref(shade.text));
  set('muted', pick(palette, shade.muted, [...grounds(), t['--color-primary-soft']], 4.55));
  set('border', ref(shade.line));
  set('track', ref(shade.line));
  set('border-strong', pick(palette, shade.strongLine, grounds(), 3.05));

  set('on-primary', ref(shade.onPrimary));
  set('primary', pick(palette, shade.primaries, [...grounds(), t['--color-on-primary']], 4.55));
  const chosen = shade.primaries.findIndex((name) => ref(name) === t['--color-primary']);
  set('primary-hover', ref(shade.primaries[Math.min(chosen + 1, shade.primaries.length - 1)]));
  set('link', t['--color-primary']);
  set('focus', t['--color-primary']);
  set('on-primary-soft', pick(palette, shade.onPrimarySoft, [t['--color-primary-soft'], t['--color-surface']], 4.55));

  for (const status of ['success', 'warning', 'danger']) {
    const soft = `--${status}-${shade.statusSoft}`;
    set(`${status}-soft`, ref(soft));
    const steps = shade.statusSteps.map((s) => `--${status}-${s}`);
    set(status, pick(palette, steps, [ref(soft), ...grounds()], 4.55));
  }
  set('pass', t['--color-success']);
  set('fail', t['--color-danger']);
  set('shadow', ref(shade.shadow));
  set('scrim', palette['--n-950'] + shade.scrim);
  set('glass', glass(value('surface'), [value('text'), value('muted')]));
  courses(mode, palette, t, courseChroma);
  return t;
}

export function buildTheme(seed: string, courseChroma = 1): Theme {
  const palette: Palette = {};
  const scale = tonalScale(seed);
  for (const step of STEPS) palette[`--p-${step}`] = scale[step];
  const neutrals = neutralScale(seed);
  for (const step of NEUTRAL_STEPS) palette[`--n-${step}`] = neutrals[step];
  const all = { ...statusPalette(), ...palette };
  return { palette, light: semantic('light', all, courseChroma), dark: semantic('dark', all, courseChroma) };
}

export function resolveVars(theme: Theme, mode: Mode): Record<string, string> {
  const palette = { ...statusPalette(), ...theme.palette };
  return Object.fromEntries(Object.entries(theme[mode]).map(([name, value]) => [name, lookup(value, palette)]));
}

const block = (selector: string, vars: Record<string, string>, extra: string[] = []) =>
  `${selector} {\n${[...extra, ...Object.entries(vars).map(([name, value]) => `${name}: ${value};`)].map((line) => `  ${line}`).join('\n')}\n}\n`;

export function themeCss(): string {
  const parts = [block(':root', statusPalette())];
  PRESETS.forEach((preset, i) => {
    const theme = buildTheme(preset.seed, preset.courseChroma);
    const own = `[data-theme='${preset.id}']`;
    const first = i === 0;
    parts.push(block(first ? `:root,\n${own}` : own, theme.palette));
    parts.push(block(first ? `:root,\n${own}[data-mode='light']` : `${own}[data-mode='light']`, theme.light, ['color-scheme: light;']));
    parts.push(block(`${own}[data-mode='dark']`, theme.dark, ['color-scheme: dark;']));
  });
  return parts.join('\n');
}
