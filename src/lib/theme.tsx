import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type ThemeMode = 'dark' | 'light';
export type FontPreset = 'modern' | 'editorial';

export const ACCENT_PRESETS = [
  { name: 'Indigo', hex: '#6366F1' },
  { name: 'Emerald', hex: '#10B981' },
  { name: 'Rose', hex: '#F43F5E' },
  { name: 'Amber', hex: '#F59E0B' },
  { name: 'Cyan', hex: '#06B6D4' },
  { name: 'Violet', hex: '#8B5CF6' },
];

const MODE_KEY = 'cutflow_theme_mode';
const ACCENT_KEY = 'cutflow_theme_accent';
const FONT_KEY = 'cutflow_theme_font';

function darkenHex(hex: string, amount = 0.14): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

interface ThemeContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
  accentColor: string;
  setAccentColor: (hex: string) => void;
  fontPreset: FontPreset;
  setFontPreset: (preset: FontPreset) => void;
  resetTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem(MODE_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [accentColor, setAccentColor] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(ACCENT_KEY);
      return saved && /^#[0-9a-fA-F]{6}$/.test(saved) ? saved : '#6366F1';
    } catch {
      return '#6366F1';
    }
  });

  const [fontPreset, setFontPreset] = useState<FontPreset>(() => {
    try {
      const saved = window.localStorage.getItem(FONT_KEY);
      return saved === 'editorial' ? 'editorial' : 'modern';
    } catch {
      return 'modern';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(mode);
    root.dataset.font = fontPreset;
    root.style.setProperty('--cf-primary', accentColor);
    root.style.setProperty('--cf-primary-hover', darkenHex(accentColor, 0.14));
    root.style.setProperty('--cf-primary-soft', `${accentColor}24`);
    try {
      window.localStorage.setItem(MODE_KEY, mode);
      window.localStorage.setItem(ACCENT_KEY, accentColor);
      window.localStorage.setItem(FONT_KEY, fontPreset);
    } catch {
      // ignore storage errors
    }
  }, [mode, accentColor, fontPreset]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      setMode,
      toggleMode: () => setMode((prev) => (prev === 'dark' ? 'light' : 'dark')),
      accentColor,
      setAccentColor,
      fontPreset,
      setFontPreset,
      resetTheme: () => {
        setMode('dark');
        setAccentColor('#6366F1');
        setFontPreset('modern');
      },
    }),
    [mode, accentColor, fontPreset]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
