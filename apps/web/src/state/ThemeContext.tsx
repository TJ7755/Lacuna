import { PALETTES, type PaletteId } from './themePalettes';
import { createStoredValue, oneOf } from './localSetting';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type Theme = 'dark' | 'light' | 'auto';
type ResolvedTheme = 'dark' | 'light';

const storedTheme = createStoredValue<Theme>({
  key: 'lacuna-theme',
  parse: oneOf<Theme>(['dark', 'light', 'auto'], 'dark'),
});

const storedPalette = createStoredValue<PaletteId>({
  key: 'lacuna-palette',
  parse: oneOf<PaletteId>(
    PALETTES.map(({ key }) => key),
    'volt',
  ),
});

function systemPrefersDark(): boolean {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

interface ThemeContextValue {
  theme: Theme;
  palette: PaletteId;
  setPalette: (palette: PaletteId) => void;
  resolvedTheme: ResolvedTheme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): Theme {
  try {
    return storedTheme.read();
  } catch {
    // Ignore storage access errors and fall back to the default.
  }
  return 'dark';
}

function readStoredPalette(): PaletteId {
  try {
    return storedPalette.read();
  } catch {
    return 'volt';
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readStoredTheme);
  const [palette, setPalette] = useState<PaletteId>(readStoredPalette);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  const resolvedTheme: ResolvedTheme = theme === 'auto' ? (systemDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    document.documentElement.dataset.palette = palette;
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
    // Update the theme-color meta tag so the browser chrome (e.g. mobile status bar)
    // matches the current palette.
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      const paper = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
      if (paper) meta.setAttribute('content', `hsl(${paper})`);
    }
  }, [resolvedTheme, palette]);

  useEffect(() => {
    try {
      storedTheme.write(theme);
      storedPalette.write(palette);
    } catch {
      // Persistence is best-effort.
    }
  }, [theme, palette]);

  // Keep the system preference in React state so every consumer, including
  // charts and browser theme metadata, updates with automatic theme changes.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => setSystemDark(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const setTheme = useCallback((next: Theme) => setThemeState(next), []);
  const toggleTheme = useCallback(
    () => setThemeState((t) => (t === 'dark' ? 'light' : t === 'light' ? 'auto' : 'dark')),
    [],
  );

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme, toggleTheme, palette, setPalette }),
    [theme, resolvedTheme, setTheme, toggleTheme, palette],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
}

/** AccentProvider also supports isolated consumers without a ThemeProvider. */
export function useThemePalette(): PaletteId {
  return useContext(ThemeContext)?.palette ?? 'volt';
}
