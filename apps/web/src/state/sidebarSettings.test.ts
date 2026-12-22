import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { useSidebarSettings } from './sidebarSettings';

const key = 'lacuna.sidebarSettings';
beforeEach(() => localStorage.clear());

it.each([null, 'not-json'])('uses the sidebar defaults for %j', (stored) => {
  if (stored !== null) localStorage.setItem(key, stored);
  const { result } = renderHook(useSidebarSettings);
  expect(result.current[0]).toEqual({ compactMode: false, showDueCounts: true });
});

it('keeps choices saved by an earlier version', () => {
  localStorage.setItem(
    key,
    JSON.stringify({ showDueCounts: false, navItems: [{ id: 'search', visible: false }] }),
  );
  const { result } = renderHook(useSidebarSettings);
  expect(result.current[0]).toEqual({ compactMode: false, showDueCounts: false });
  act(() => result.current[1]({ compactMode: true }));
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual({
    showDueCounts: false,
    compactMode: true,
  });
});
