import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useDistraction } from './useDistraction';

describe('useDistraction', () => {
  it('marks the card as distracted when the window blurs during the question phase', () => {
    const { result } = renderHook(() => useDistraction());

    act(() => {
      result.current.beginCard();
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });

    expect(result.current.wasDistracted()).toBe(true);
  });

  it('marks the card as distracted when the window blurs while the answer is visible', () => {
    const { result } = renderHook(() => useDistraction());

    act(() => {
      result.current.beginCard();
      result.current.setAnswerVisible(true);
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });

    expect(result.current.wasDistracted()).toBe(true);
  });

  it('resets the per-card distraction flag when a new card begins', () => {
    const { result } = renderHook(() => useDistraction());

    act(() => {
      result.current.beginCard();
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current.wasDistracted()).toBe(true);

    act(() => {
      result.current.beginCard();
    });
    expect(result.current.wasDistracted()).toBe(false);
  });
});
