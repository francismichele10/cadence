import * as SecureStore from 'expo-secure-store';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';

export const LightPalette = {
  mode: 'light' as const,
  canvas: '#FAF9F6',
  surfaceSoft: '#F3F2EE',
  surfacePill: '#F5F4F0',
  white: '#FFFFFF',
  ink: '#141615',
  inkSecondary: '#4A4D4B',
  inkMuted: '#7B7E7C',
  inkSubtle: '#9C9F9C',
  border: '#E8E6E0',

  // Hero mint-green banner
  heroMint: '#C9E6D8',
  heroMintGradient: ['#C9E6D8', '#BCE2D1', '#CBEAD9'] as const,
  heroMintText: '#16241E',
  heroMintSubtext: '#394D44',
  heroStemGreen: '#18C690',

  // Today's Plan 2-column cards
  taupeCard: '#D6CFC0',
  taupeCardSubtext: '#46423A',
  coralCard: '#EE8C6E',
  coralCardSubtext: '#49251A',
  cardVariants: [
    { bg: '#C6DDD2', sub: '#2E463B' }, // Muted Sage
    { bg: '#CFD6E8', sub: '#343D54' }, // Dusty Periwinkle
    { bg: '#E7D5B8', sub: '#4D3D27' }, // Soft Amber Sand
    { bg: '#E6CDD4', sub: '#4E313A' }, // Muted Dusty Rose
    { bg: '#CBE0E2', sub: '#2C4447' }, // Cool Slate Mint
    { bg: '#DDD2E6', sub: '#41324D' }, // Soft Lavender Mist
    { bg: '#DCE2C8', sub: '#3E452B' }, // Pale Olive Linen
  ] as readonly { bg: string; sub: string }[],
  cardInk: '#141615',

  // Date strip active pill
  activePill: '#141514',
  activePillText: '#FFFFFF',
  activePillSubtext: 'rgba(255,255,255,0.85)',

  // Blush accent
  blushCard: '#EED3CA',

  // Status colors
  danger: '#C94A38',
  success: '#1C8E64',
};

export const DarkPalette: ThemePalette = {
  mode: 'dark',
  canvas: '#101211',
  surfaceSoft: '#1A1D1B',
  surfacePill: '#1E2220',
  white: '#242826',
  ink: '#F2F4F3',
  inkSecondary: '#C8CDCA',
  inkMuted: '#929894',
  inkSubtle: '#6B706D',
  border: '#2A2F2C',

  // Hero mint-green banner (deep sage-mint for dark mode)
  heroMint: '#1D3B30',
  heroMintGradient: ['#1E3E32', '#173228', '#224538'] as const,
  heroMintText: '#E8F6EF',
  heroMintSubtext: '#A9CBBC',
  heroStemGreen: '#26D69D',

  // Today's Plan 2-column cards (rich muted taupe & terracotta)
  taupeCard: '#36332C',
  taupeCardSubtext: '#C8C1B4',
  coralCard: '#7D3E2D',
  coralCardSubtext: '#F2C9BC',
  cardVariants: [
    { bg: '#233A31', sub: '#B4D1C4' }, // Deep Sage
    { bg: '#2B3246', sub: '#C0C8E0' }, // Deep Slate Blue
    { bg: '#433827', sub: '#D9C7AA' }, // Deep Amber Umber
    { bg: '#3E2B33', sub: '#D9B8C4' }, // Deep Plum Rose
    { bg: '#23383B', sub: '#B2CFD3' }, // Deep Teal Slate
    { bg: '#342B42', sub: '#C7BBE0' }, // Deep Lavender Slate
    { bg: '#313825', sub: '#C4CEA9' }, // Deep Olive Moss
  ] as readonly { bg: string; sub: string }[],
  cardInk: '#F6F5F2',

  // Date strip active pill
  activePill: '#F2F4F3',
  activePillText: '#101211',
  activePillSubtext: 'rgba(16,18,17,0.72)',

  // Blush accent
  blushCard: '#382824',

  // Status colors
  danger: '#E36A58',
  success: '#34C78F',
};

export type ThemePalette = {
  mode: 'light' | 'dark';
  canvas: string;
  surfaceSoft: string;
  surfacePill: string;
  white: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  inkSubtle: string;
  border: string;
  heroMint: string;
  heroMintGradient: readonly [string, string, string];
  heroMintText: string;
  heroMintSubtext: string;
  heroStemGreen: string;
  taupeCard: string;
  taupeCardSubtext: string;
  coralCard: string;
  coralCardSubtext: string;
  cardVariants: readonly { bg: string; sub: string }[];
  cardInk: string;
  activePill: string;
  activePillText: string;
  activePillSubtext: string;
  blushCard: string;
  danger: string;
  success: string;
};

// Backwards-compatible default export for static references
export const Palette = LightPalette;

export const CardRadii = {
  card: 24,
  pill: 999,
  bubble: 14,
  button: 18,
} as const;

const THEME_STORAGE_KEY = 'michele_theme_mode';

interface ThemeContextValue {
  isDark: boolean;
  palette: ThemePalette;
  toggleTheme: () => void;
  setThemeMode: (mode: 'light' | 'dark') => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  isDark: false,
  palette: LightPalette,
  toggleTheme: () => {},
  setThemeMode: () => {},
});

export function MicheleThemeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mode, setMode] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let saved: string | null = null;
        if (Platform.OS !== 'web') {
          saved = await SecureStore.getItemAsync(THEME_STORAGE_KEY);
        } else if (typeof window !== 'undefined' && window.localStorage) {
          saved = window.localStorage.getItem(THEME_STORAGE_KEY);
        }
        if (!cancelled && (saved === 'dark' || saved === 'light')) {
          setMode(saved);
        }
      } catch {
        // Ignore storage errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const persistMode = async (next: 'light' | 'dark') => {
    setMode(next);
    try {
      if (Platform.OS !== 'web') {
        await SecureStore.setItemAsync(THEME_STORAGE_KEY, next);
      } else if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const value: ThemeContextValue = {
    isDark: mode === 'dark',
    palette: mode === 'dark' ? DarkPalette : LightPalette,
    toggleTheme: () => {
      void persistMode(mode === 'dark' ? 'light' : 'dark');
    },
    setThemeMode: (next) => {
      void persistMode(next);
    },
  };

  return React.createElement(ThemeContext.Provider, { value }, children);
}

export function useAppTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
