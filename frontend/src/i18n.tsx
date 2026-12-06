import { createContext, Fragment, useCallback, useContext, useState, type ReactNode } from 'react';
import en, { type Messages } from './locales/en';
import tr from './locales/tr';

// The interface language. Every text the UI shows comes from locales/<lang>.ts through t(). Texts the backend sends
// (error messages, plan warnings) are English; for the error codes the UI knows, locales/<lang>.ts has its own text.

export type Lang = 'en' | 'tr';
export type MessageKey = keyof Messages;

export const LANGUAGES: { value: Lang; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'tr', label: 'Türkçe' },
];

const DICTIONARIES: Record<Lang, Messages> = { en, tr };
const STORAGE_KEY = 'fig-lang';

/** The saved choice; without one the browser's language when it is Turkish, otherwise English. */
export function initialLang(stored: string | null = readStored(), browser: readonly string[] = browserLanguages()): Lang {
  if (stored === 'en' || stored === 'tr') return stored;
  return browser.some((l) => l.toLowerCase().startsWith('tr')) ? 'tr' : 'en';
}

function readStored(): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function browserLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  return navigator.languages?.length ? navigator.languages : [navigator.language];
}

let current: Lang = 'en';

export function getLang(): Lang {
  return current;
}

/** The BCP 47 locale for dates and numbers in the current language. */
export function locale(lang: Lang = current): string {
  return lang === 'tr' ? 'tr-TR' : 'en-GB';
}

export function applyLang(lang: Lang) {
  current = lang;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

/** The text for a key in the current language, with {name} placeholders filled in. */
export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  const text = DICTIONARIES[current][key] ?? en[key] ?? key;
  return vars ? text.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all)) : text;
}

/** The UI's own text for a backend error code, when it has one. */
/** A backend answer with a code and an English message, in the interface language: English keeps the backend's words. */
export function backendText(code: string | undefined, message: string): string {
  return (current === 'en' ? undefined : errorText(code)) ?? message;
}

export function errorText(code: string | undefined): string | undefined {
  if (!code) return undefined;
  const key = `error.${code}` as MessageKey;
  return key in DICTIONARIES[current] ? DICTIONARIES[current][key] : undefined;
}

interface LanguageState {
  /** The language shown: a course's forced language inside that course, else the user's choice. */
  lang: Lang;
  /** The user's own choice (Settings), kept while a course forces another language. */
  chosen: Lang;
  setLang: (lang: Lang) => void;
  /** A course's forced language (REQ-CRS-12), or null outside such a course. */
  setForced: (lang: Lang | null) => void;
}

const LanguageContext = createContext<LanguageState>({ lang: 'en', chosen: 'en', setLang: () => {}, setForced: () => {} });

applyLang(initialLang());

/**
 * Holds the language. Changing it renders the children again from scratch (key), so every t() call, also in helpers
 * outside React, gives the new language.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [chosen, setChosen] = useState<Lang>(current);
  const [forced, setForcedState] = useState<Lang | null>(null);
  const lang = forced ?? chosen;
  // t() reads the module's language, so it must be the shown one before the children render.
  if (current !== lang) applyLang(lang);
  const setLang = useCallback((next: Lang) => {
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Private mode: the choice holds until the page is closed.
    }
    setChosen(next);
  }, []);
  const setForced = useCallback((next: Lang | null) => setForcedState(next), []);
  return (
    <LanguageContext.Provider value={{ lang, chosen, setLang, setForced }}>
      <Fragment key={lang}>{children}</Fragment>
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageState {
  return useContext(LanguageContext);
}
