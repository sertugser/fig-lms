import { PRESETS, buildTheme, type Mode } from './color';

export const STYLES = ['soft', 'plain', 'glass'] as const;
export const MODES = ['light', 'dark', 'system'] as const;

export type Style = (typeof STYLES)[number];
export type ModeChoice = (typeof MODES)[number];

export interface Appearance {
  theme: string;
  style: Style;
  mode: ModeChoice;
  seed: string;
}

export const STORAGE_KEY = 'fig-appearance';
export const DEFAULT: Appearance = { theme: 'coral', style: 'glass', mode: 'light', seed: '#c2410c' };

type Reader = Pick<Storage, 'getItem'>;
type Writer = Pick<Storage, 'setItem'>;

interface Root {
  setAttribute: (name: string, value: string) => void;
  style: { setProperty: (name: string, value: string) => void; removeProperty: (name: string) => unknown };
}

const oneOf = <T extends string>(allowed: readonly T[], value: unknown, otherwise: T): T =>
  allowed.includes(value as T) ? (value as T) : otherwise;

export function parse(stored: string | null): Appearance {
  let raw: Partial<Record<keyof Appearance, unknown>> = {};
  try {
    const found = JSON.parse(stored ?? '{}');
    if (found && typeof found === 'object') raw = found;
  } catch {
    return DEFAULT;
  }
  const themes = [...PRESETS.map((p) => p.id), 'custom'];
  return {
    theme: oneOf(themes, raw.theme, DEFAULT.theme),
    style: oneOf(STYLES, raw.style, DEFAULT.style),
    mode: oneOf(MODES, raw.mode, DEFAULT.mode),
    seed: typeof raw.seed === 'string' && /^#[0-9a-f]{6}$/i.test(raw.seed) ? raw.seed.toLowerCase() : DEFAULT.seed,
  };
}

export function resolveMode(choice: ModeChoice, systemDark: boolean): Mode {
  if (choice === 'system') return systemDark ? 'dark' : 'light';
  return choice;
}

export function load(storage: Reader): Appearance {
  try {
    return parse(storage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT;
  }
}

function customVars(seed: string): Record<Mode, Record<string, string>> {
  const theme = buildTheme(seed);
  return { light: { ...theme.palette, ...theme.light }, dark: { ...theme.palette, ...theme.dark } };
}

export function save(storage: Writer, appearance: Appearance): void {
  const vars = appearance.theme === 'custom' ? customVars(appearance.seed) : undefined;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...appearance, vars }));
  } catch {
    return;
  }
}

export function applyAppearance(root: Root, appearance: Appearance, systemDark: boolean): void {
  const mode = resolveMode(appearance.mode, systemDark);
  root.setAttribute('data-theme', appearance.theme);
  root.setAttribute('data-style', appearance.style);
  root.setAttribute('data-mode', mode);
  const vars = customVars(appearance.theme === 'custom' ? appearance.seed : DEFAULT.seed)[mode];
  for (const [name, value] of Object.entries(vars)) {
    if (appearance.theme === 'custom') root.style.setProperty(name, value);
    else root.style.removeProperty(name);
  }
}
