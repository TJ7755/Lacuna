import { describe, expect, it } from 'vitest';
import { defaultFsrsParameters } from '@lacuna/core/fsrs/params';
import type { Card, Course } from '@lacuna/core/db/types';
import { courseBars, fitBars, keepPlaces, type BarState, type CourseBar } from './courseBars';

const NOW = Date.UTC(2026, 4, 21, 12);
const DAY = 86_400_000;

const course = {
  id: 'bio',
  name: 'Biology',
  timeZone: 'UTC',
  fsrsParameters: defaultFsrsParameters(),
} as unknown as Course;

const card = (id: string, fields: Partial<Card> = {}) =>
  ({
    id,
    courseId: 'bio',
    primaryLessonId: null,
    stability: 8,
    stabilityFast: 1,
    difficulty: 5,
    lastReviewed: NOW - 3 * DAY,
    reps: 2,
    lapses: 0,
    state: 2,
    due: NOW + 5 * DAY,
    history: [],
    ...fields,
  }) as unknown as Card;

const bars = (cards: Card[], subject = course) =>
  courseBars(subject, cards, { lessons: [], assessments: [] }, NOW);
const bar = (cardId: string, state: BarState = 'rest', recall = 0.5): CourseBar => ({
  cardId,
  recall,
  state,
});

describe('courseBars', () => {
  it('puts known cards first, then due cards weakest last, then finished ones', () => {
    const result = bars([
      card('done', { history: [{ timestamp: NOW - 1000 }] as Card['history'] }),
      card('weak', { stability: 1, due: NOW - 1 }),
      card('fair', { stability: 6, due: NOW - 1 }),
      card('low', { stability: 4 }),
      card('high', { stability: 90 }),
    ]);
    expect(result.map((row) => [row.cardId, row.state])).toEqual([
      ['high', 'rest'],
      ['low', 'rest'],
      ['fair', 'due'],
      ['weak', 'due'],
      ['done', 'done'],
    ]);
  });

  it('leaves out cards not yet met and cards set aside', () => {
    const result = bars([
      card('new', { state: 0, due: null as unknown as undefined, lastReviewed: undefined }),
      card('suspended', { suspended: true }),
      card('kept'),
    ]);
    expect(result.map((row) => row.cardId)).toEqual(['kept']);
  });

  it('shows recall on the exam day rather than today', () => {
    const withExam = { ...course, examDate: NOW + 60 * DAY } as Course;
    expect(bars([card('a')], withExam)[0]!.recall).toBeLessThan(bars([card('a')])[0]!.recall);
  });
});

describe('keepPlaces', () => {
  it('keeps the order seen before, drops removed cards and appends new ones', () => {
    const next = [bar('new'), bar('b', 'done'), bar('a')];
    expect(keepPlaces(['a', 'gone', 'b'], next).map((row) => row.cardId)).toEqual([
      'a',
      'b',
      'new',
    ]);
  });
});

describe('fitBars', () => {
  it('merges known cards before today’s, and covers every card once', () => {
    const all = [
      ...Array.from({ length: 500 }, (_, i) => bar(`r${i}`)),
      ...Array.from({ length: 10 }, (_, i) => bar(`d${i}`, 'due')),
    ];
    const drawn = fitBars(all, 100);
    expect(drawn).toHaveLength(100);
    expect(drawn.slice(-10).map((row) => row.cardIds)).toEqual(
      Array.from({ length: 10 }, (_, i) => [`d${i}`]),
    );
    expect(drawn.flatMap((row) => row.cardIds)).toEqual(all.map((row) => row.cardId));
  });
});
