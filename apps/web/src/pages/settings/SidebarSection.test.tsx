import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { SidebarSection } from './SidebarSection';

vi.mock('../../state/motionSpeed', () => ({
  useMotionSpeed: () => ['off'],
  speedMultiplier: () => 0,
}));

const key = 'lacuna.sidebarSettings';
beforeEach(() => localStorage.removeItem(key));

it('saves what each course in the list shows', () => {
  render(<SidebarSection />);
  fireEvent.click(screen.getByRole('switch', { name: 'Show due cards' }));
  fireEvent.click(screen.getByRole('switch', { name: 'Show bars' }));
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual({
    showDueCounts: false,
    compactMode: true,
  });
});
