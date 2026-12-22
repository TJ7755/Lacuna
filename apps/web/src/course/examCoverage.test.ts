import { describe, expect, it } from 'vitest';
import { coverageChanges, lessonsAfter, newExamName } from './examCoverage';
import { makeCard } from './path.testFixtures';

const order = ['a', 'b', 'c'];

describe('choosing an exam’s lessons', () => {
  it('adds or removes one lesson, or takes everything up to it', () => {
    expect([...lessonsAfter(order, new Set(['a']), 'c', false)!]).toEqual(['a', 'c']);
    expect([...lessonsAfter(order, new Set(['a', 'c']), 'a', false)!]).toEqual(['c']);
    expect([...lessonsAfter(order, new Set(['c']), 'b', true)!]).toEqual(['a', 'b']);
  });

  it('never leaves an exam without a lesson', () => {
    expect(lessonsAfter(order, new Set(['a']), 'a', false)).toBeNull();
  });

  it('goes back to following the course once its lessons are put back', () => {
    const before = { following: ['a', 'b'], excludedCardIds: ['b1'] };
    const cards = [
      makeCard({ id: 'a1', primaryLessonId: 'a' }),
      makeCard({ id: 'b1', primaryLessonId: 'b' }),
    ];
    expect(coverageChanges(new Set(['a']), order, before, cards, [])).toMatchObject({
      coverageMode: 'custom',
      lessonIds: ['a'],
      excludedCardIds: [],
    });
    expect(coverageChanges(new Set(['b', 'a']), order, before, cards, [])).toMatchObject({
      coverageMode: 'prefix',
      lessonIds: undefined,
      excludedCardIds: ['b1'],
    });
  });

  it('gives a new exam a name of its own', () => {
    expect(newExamName([{ name: 'New exam' }, { name: 'New exam 2' }])).toBe('New exam 3');
  });
});
