import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT, STORAGE_KEY, applyAppearance, load, parse, resolveMode, save, type Appearance } from './appearance';

function fakeRoot() {
  const attributes: Record<string, string> = {};
  const properties: Record<string, string> = {};
  return {
    attributes,
    properties,
    setAttribute: (name: string, value: string) => {
      attributes[name] = value;
    },
    style: {
      setProperty: (name: string, value: string) => {
        properties[name] = value;
      },
      removeProperty: (name: string) => {
        delete properties[name];
      },
    },
  };
}

function fakeStorage(initial?: string) {
  const values = new Map<string, string>(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

const broken = {
  getItem: (): string | null => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

const custom: Appearance = { theme: 'custom', mode: 'system', seed: '#ffee00' };

describe('parse', () => {
  it('starts with the light coral look', () => {
    expect(parse(null)).toEqual({ theme: 'coral', mode: 'light', seed: '#c2410c' });
    expect(parse('not json')).toEqual(DEFAULT);
    expect(parse('7')).toEqual(DEFAULT);
  });

  it('keeps what is valid and replaces only what is not', () => {
    expect(parse(JSON.stringify({ theme: 'blue', mode: 'dark', seed: 'red' }))).toEqual({ theme: 'blue', mode: 'dark', seed: '#c2410c' });
    expect(parse(JSON.stringify(custom))).toEqual(custom);
  });

  it('forgets a design style saved before there was only one', () => {
    expect(parse(JSON.stringify({ ...custom, style: 'soft' }))).toEqual(custom);
  });
});

describe('resolveMode', () => {
  it('follows the system only when asked to', () => {
    expect(resolveMode('system', true)).toBe('dark');
    expect(resolveMode('system', false)).toBe('light');
    expect(resolveMode('light', true)).toBe('light');
  });
});

describe('load and save', () => {
  it('reads back what was saved', () => {
    const storage = fakeStorage();
    save(storage, custom);
    expect(load(storage)).toEqual(custom);
  });

  it('works without storage', () => {
    expect(load(broken)).toEqual(DEFAULT);
    expect(() => save(broken, custom)).not.toThrow();
  });
});

describe('applyAppearance', () => {
  it('marks the page with the theme, the glass style and the resolved mode', () => {
    const root = fakeRoot();
    applyAppearance(root, { ...DEFAULT, theme: 'violet', mode: 'system' }, true);
    expect(root.attributes).toEqual({ 'data-theme': 'violet', 'data-style': 'glass', 'data-mode': 'dark' });
    expect(root.properties).toEqual({});
  });

  it('writes the colours of a custom theme and takes them away again', () => {
    const root = fakeRoot();
    applyAppearance(root, custom, false);
    expect(root.properties['--color-primary']).toMatch(/^var\(--p-\d+\)$/);
    expect(root.properties['--p-600']).toMatch(/^#[0-9a-f]{6}$/);
    expect(root.properties['color-scheme']).toBeUndefined();
    applyAppearance(root, DEFAULT, false);
    expect(root.properties).toEqual({});
  });
});

describe('theme-boot.js, which runs before the first paint', () => {
  const source = readFileSync(new URL('../../public/theme-boot.js', import.meta.url), 'utf8');
  const run = (storage: unknown, systemDark: boolean) => {
    const root = fakeRoot();
    new Function('document', 'localStorage', 'matchMedia', source)(
      { documentElement: root },
      storage,
      () => ({ matches: systemDark }),
    );
    return root;
  };

  it('shows the default look when nothing was saved or storage is blocked', () => {
    for (const storage of [fakeStorage(), fakeStorage('not json'), broken])
      expect(run(storage, true).attributes).toEqual({ 'data-theme': 'coral', 'data-style': 'glass', 'data-mode': 'light' });
  });

  it('shows glass to someone who had saved another style', () => {
    const stored = fakeStorage(JSON.stringify({ theme: 'blue', style: 'plain', mode: 'light' }));
    expect(run(stored, false).attributes['data-style']).toBe('glass');
  });

  it('shows the saved look, with the colours of a custom theme', () => {
    const storage = fakeStorage();
    save(storage, custom);
    const root = run(storage, true);
    expect(root.attributes).toEqual({ 'data-theme': 'custom', 'data-style': 'glass', 'data-mode': 'dark' });
    const applied = fakeRoot();
    applyAppearance(applied, custom, true);
    expect(root.properties).toEqual(applied.properties);
  });
});
