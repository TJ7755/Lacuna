import { describe, expect, it } from 'vitest';
import { courseColours } from './colour';

describe('courseColours', () => {
  it('gives the first six courses distinct colours and cycles after them', () => {
    const colours = courseColours(['g', 'f', 'e', 'd', 'c', 'b', 'a', 'a']);
    expect([...colours.values()].slice(0, 6)).toEqual(
      [1, 2, 3, 4, 5, 6].map((slot) => `hsl(var(--series-${slot}))`),
    );
    expect(colours.get('a')).toBe(colours.get('g'));
    expect(courseColours([]).size).toBe(0);
  });

  it('leaves every existing course alone when one is added', () => {
    const before = courseColours(['z', 'm']);
    const after = courseColours(['z', 'm', 'a']);
    expect([...after].slice(0, 2)).toEqual([...before]);
  });
});
