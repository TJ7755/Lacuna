import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { useThemePalette } from './ThemeContext';
import { paletteDefaultAccent } from './themePalettes';
import { createStoredValue } from './localSetting';

// A device-local accent-colour control. The chosen accent is applied as a
// `data-accent` attribute on the document root; index.css then switches the
// --accent custom properties (with separate light/dark variants) to match.
// Mirrors ThemeContext and FontScaleContext.

const STORAGE_KEY = 'lacuna-accent';
const VOLT_ADOPTION_KEY = 'lacuna-volt-accent-adopted';

export interface Accent {
  key: string;
  label: string;
  /** Representative colour used for the swatch shown in Settings. */
  swatch: string;
}

/** The selectable accent overrides. */
export const ACCENTS: readonly Accent[] = [
  { key: 'volt', label: 'Volt', swatch: 'hsl(73 100% 62%)' },
  { key: 'amber', label: 'Amber', swatch: 'hsl(32 90% 48%)' },
  { key: 'red', label: 'Red', swatch: 'hsl(6 90% 48%)' },
  { key: 'rose', label: 'Rose', swatch: 'hsl(340 90% 48%)' },
  { key: 'pink', label: 'Pink', swatch: 'hsl(320 80% 52%)' },
  { key: 'violet', label: 'Violet', swatch: 'hsl(265 80% 55%)' },
  { key: 'blue', label: 'Blue', swatch: 'hsl(217 90% 52%)' },
  { key: 'teal', label: 'Teal', swatch: 'hsl(186 90% 38%)' },
  { key: 'green', label: 'Green', swatch: 'hsl(150 70% 38%)' },
] as const;

const DEFAULT_ACCENT = 'default';

interface AccentValue {
  accent: string;
  accentOverride: string;
  setAccent: (accent: string) => void;
}

const AccentContext = createContext<AccentValue | null>(null);

const storedAccent = createStoredValue({ key: STORAGE_KEY, parse: (raw) => raw });
const voltAdoption = createStoredValue({ key: VOLT_ADOPTION_KEY, parse: (raw) => raw });

function readStored(): string {
  try {
    const stored = storedAccent.read();
    // Amber was saved automatically by the previous default. Adopt Volt once,
    // then honour a deliberate return to Amber and all other saved accents.
    if (stored === 'amber' && !voltAdoption.read()) return DEFAULT_ACCENT;
    if (stored && ACCENTS.some((a) => a.key === stored)) return stored;
  } catch {
    // Ignore storage access errors and fall back to the default.
  }
  return DEFAULT_ACCENT;
}

export function AccentProvider({ children }: { children: ReactNode }) {
  const palette = useThemePalette();
  const [accentOverride, setAccentState] = useState<string>(readStored);
  const accent = accentOverride === 'default' ? paletteDefaultAccent(palette) : accentOverride;

  useEffect(() => {
    if (accentOverride === 'default') delete document.documentElement.dataset.accent;
    else document.documentElement.dataset.accent = accentOverride;
    try {
      storedAccent.write(accentOverride);
      voltAdoption.write('1');
    } catch {
      // Persistence is best-effort.
    }
  }, [accentOverride]);

  const setAccent = useCallback((next: string) => {
    setAccentState(ACCENTS.some((a) => a.key === next) ? next : DEFAULT_ACCENT);
  }, []);

  return (
    <AccentContext.Provider value={{ accent, accentOverride, setAccent }}>
      {children}
    </AccentContext.Provider>
  );
}

export function useAccent(): AccentValue {
  const ctx = useContext(AccentContext);
  if (!ctx) throw new Error('useAccent must be used within an AccentProvider');
  return ctx;
}
