import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadPomodoroSettings } from '../../hooks/usePomodoro';
import { PomodoroSection } from './PomodoroSection';

describe('PomodoroSection', () => {
  beforeEach(() => localStorage.clear());

  it.each([
    ['Focus', 'workMinutes', 120],
    ['Short break', 'shortBreakMinutes', 60],
    ['Long break', 'longBreakMinutes', 60],
  ] as const)('saves %s up to its limit', (label, setting, max) => {
    render(<PomodoroSection />);
    const slider = screen.getByRole('slider', { name: label });
    expect(slider).toHaveAttribute('max', String(max));

    fireEvent.change(slider, { target: { value: '37' } });
    expect(slider).toHaveAttribute('aria-valuetext', '37 min');
    expect(loadPomodoroSettings()[setting]).toBe(37);
  });

  it('saves whether breaks start by themselves', () => {
    render(<PomodoroSection />);
    const before = loadPomodoroSettings().autoStartBreaks;
    fireEvent.click(screen.getByRole('switch', { name: 'Start breaks automatically' }));
    expect(loadPomodoroSettings().autoStartBreaks).toBe(!before);
  });
});
