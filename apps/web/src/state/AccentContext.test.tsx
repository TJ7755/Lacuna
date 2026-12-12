import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider, useTheme } from './ThemeContext';
import { AccentProvider, useAccent } from './AccentContext';

function Consumer() {
  const { accent, accentOverride, setAccent } = useAccent();
  return (
    <>
      <output aria-label="Accent">{accent}</output>
      <output aria-label="Override">{accentOverride}</output>
      <button onClick={() => setAccent('default')}>Default</button>
      <button onClick={() => setAccent('amber')}>Amber</button>
    </>
  );
}

describe('Volt accent adoption', () => {
  beforeEach(() => localStorage.clear());

  it('adopts Volt on a fresh install and replaces the old saved amber default only once', () => {
    const fresh = render(
      <AccentProvider>
        <Consumer />
      </AccentProvider>,
    );
    expect(screen.getByLabelText('Accent')).toHaveTextContent('volt');
    fresh.unmount();
    localStorage.clear();
    localStorage.setItem('lacuna-accent', 'amber');
    const upgraded = render(
      <AccentProvider>
        <Consumer />
      </AccentProvider>,
    );
    expect(screen.getByLabelText('Accent')).toHaveTextContent('volt');
    fireEvent.click(screen.getByRole('button', { name: 'Amber' }));
    expect(screen.getByLabelText('Accent')).toHaveTextContent('amber');
    upgraded.unmount();
    render(
      <AccentProvider>
        <Consumer />
      </AccentProvider>,
    );
    expect(screen.getByLabelText('Accent')).toHaveTextContent('amber');
  });

  it('retains a saved alternative accent', () => {
    localStorage.setItem('lacuna-accent', 'blue');
    render(
      <AccentProvider>
        <Consumer />
      </AccentProvider>,
    );
    expect(screen.getByLabelText('Accent')).toHaveTextContent('blue');
  });
});

function PaletteChoice() {
  const { setPalette } = useTheme();
  return <button onClick={() => setPalette('heather')}>Heather</button>;
}

it('follows palette defaults until explicitly overridden, and restores inheritance after reload', () => {
  localStorage.clear();
  localStorage.setItem('lacuna-palette', 'paper');
  const content = (
    <ThemeProvider>
      <AccentProvider>
        <Consumer />
        <PaletteChoice />
      </AccentProvider>
    </ThemeProvider>
  );
  const view = render(content);
  expect(screen.getByLabelText('Override')).toHaveTextContent('default');
  expect(screen.getByLabelText('Accent')).toHaveTextContent('amber');
  expect(document.documentElement).not.toHaveAttribute('data-accent');
  fireEvent.click(screen.getByRole('button', { name: 'Amber' }));
  fireEvent.click(screen.getByRole('button', { name: 'Heather' }));
  expect(screen.getByLabelText('Override')).toHaveTextContent('amber');
  expect(document.documentElement.dataset.accent).toBe('amber');
  fireEvent.click(screen.getByRole('button', { name: 'Default' }));
  expect(screen.getByLabelText('Accent')).toHaveTextContent('rose');
  expect(document.documentElement).not.toHaveAttribute('data-accent');
  view.unmount();
  render(content);
  expect(screen.getByLabelText('Accent')).toHaveTextContent('rose');
  expect(screen.getByLabelText('Override')).toHaveTextContent('default');
});
