import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { DEFAULT, applyAppearance, load, save, type Appearance } from './appearance';

interface Theme {
  appearance: Appearance;
  change: (patch: Partial<Appearance>) => void;
}

const ThemeContext = createContext<Theme | null>(null);
const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)');

function storage(): Storage | { getItem: () => null; setItem: () => void } {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => undefined };
  }
}

function paint(appearance: Appearance) {
  const root = document.documentElement;
  applyAppearance(root, appearance, systemDark().matches);
  const colour = getComputedStyle(root).getPropertyValue('--color-bg').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colour);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>(() => (typeof window === 'undefined' ? DEFAULT : load(storage())));

  useEffect(() => {
    paint(appearance);
    const media = systemDark();
    const follow = () => paint(appearance);
    media.addEventListener('change', follow);
    return () => media.removeEventListener('change', follow);
  }, [appearance]);

  const change = useCallback((patch: Partial<Appearance>) => {
    const root = document.documentElement;
    root.setAttribute('data-switching', '');
    setAppearance((current) => {
      const next = { ...current, ...patch };
      save(storage(), next);
      return next;
    });
    window.setTimeout(() => root.removeAttribute('data-switching'), 320);
  }, []);

  return <ThemeContext.Provider value={{ appearance, change }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme outside ThemeProvider');
  return theme;
}
