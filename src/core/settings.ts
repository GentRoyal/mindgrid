import { getState, subscribe, updateSettings } from './store';
import type { Settings, ThemeMode } from './types';

const THEME_COLORS: Record<'light' | 'dark', string> = {
  light: '#f6f7fb',
  dark: '#0b0d18',
};

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'system') return systemDark.matches ? 'dark' : 'light';
  return mode;
}

function apply(s: Settings) {
  const root = document.documentElement;

  // Leave the attribute off for "system" so the CSS media query drives it.
  if (s.theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', s.theme);

  root.setAttribute('data-text', s.largeText ? 'large' : 'normal');

  // Keep the iOS status bar / Android chrome in sync with the resolved theme.
  const resolved = resolveTheme(s.theme);
  document
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    .forEach((m) => m.setAttribute('content', THEME_COLORS[resolved]));
}

/** Wire settings to the document and keep them in sync with the store. */
export function initSettings() {
  apply(getState().settings);
  subscribe((s) => apply(s.settings));
  systemDark.addEventListener('change', () => {
    if (getState().settings.theme === 'system') apply(getState().settings);
  });
}

export const getSettings = (): Settings => getState().settings;

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  updateSettings({ [key]: value } as Partial<Settings>);
}

export { resolveTheme };
