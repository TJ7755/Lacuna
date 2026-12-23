import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useVisibleViewport } from './useVisibleViewport';

it('follows a panned keyboard, leaves pinch zoom alone and resets when leaving the app', () => {
  const viewport = Object.assign(new EventTarget(), {
    height: window.innerHeight - 280,
    offsetTop: 0,
    scale: 1,
  });
  vi.stubGlobal('visualViewport', viewport);
  const root = document.documentElement;
  const field = document.body.appendChild(document.createElement('input'));
  field.focus();
  try {
    const { unmount } = renderHook(useVisibleViewport);
    expect(root.style.getPropertyValue('--visible-height')).toBe(`${viewport.height}px`);
    expect(root.hasAttribute('data-keyboard')).toBe(true);
    viewport.offsetTop = 32;
    viewport.dispatchEvent(new Event('scroll'));
    expect(root.style.getPropertyValue('--visible-top')).toBe('32px');
    viewport.scale = 2;
    viewport.dispatchEvent(new Event('resize'));
    expect(root.style.getPropertyValue('--visible-height')).toBe('');
    viewport.scale = 1;
    viewport.dispatchEvent(new Event('resize'));
    unmount();
    expect(root.hasAttribute('data-keyboard')).toBe(false);
    expect(root.style.getPropertyValue('--visible-top')).toBe('');
    expect(root.style.getPropertyValue('--visible-height')).toBe('');
  } finally {
    field.remove();
    vi.unstubAllGlobals();
  }
});
