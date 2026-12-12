import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider, useTheme } from './ThemeContext';

function Consumer() {
  const { resolvedTheme, palette, setPalette } = useTheme();
  return (
    <>
      <output>{resolvedTheme}</output>
      <output>{palette}</output>
      <button onClick={() => setPalette('paper')}>Paper</button>
    </>
  );
}

describe('ThemeProvider', () => {
  beforeEach(() => localStorage.clear());

  it('persists palette changes independently of the saved mode and rejects unknown palettes', () => {
    localStorage.setItem('lacuna-theme', 'light');
    localStorage.setItem('lacuna-palette', 'unknown');
    const view = render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>,
    );
    expect(screen.getByText('volt')).toBeInTheDocument();
    expect(document.documentElement.dataset.palette).toBe('volt');
    fireEvent.click(screen.getByRole('button', { name: 'Paper' }));
    expect(document.documentElement.dataset.palette).toBe('paper');
    expect(localStorage.getItem('lacuna-palette')).toBe('paper');
    view.unmount();
    render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>,
    );
    expect(screen.getByText('paper')).toBeInTheDocument();
    expect(screen.getByText('light')).toBeInTheDocument();
  });
  it('opens a fresh install in Volt dark mode without overriding a saved light theme', () => {
    localStorage.removeItem('lacuna-theme');
    const view = render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>,
    );
    expect(screen.getByText('dark')).toBeInTheDocument();
    view.unmount();
    localStorage.setItem('lacuna-theme', 'light');
    render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>,
    );
    expect(screen.getByText('light')).toBeInTheDocument();
  });
  it('updates consumers when the system theme changes in auto mode', () => {
    let listener: ((event: MediaQueryListEvent) => void) | undefined;
    const mediaQuery = {
      matches: false,
      addEventListener: (_event: string, next: (event: MediaQueryListEvent) => void) => {
        listener = next;
      },
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => mediaQuery),
    );
    localStorage.setItem('lacuna-theme', 'auto');
    render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>,
    );
    expect(screen.getByText('light')).toBeInTheDocument();
    mediaQuery.matches = true;
    act(() => listener?.({ matches: true } as MediaQueryListEvent));
    expect(screen.getByText('dark')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
