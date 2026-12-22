import { describe, expect, it } from 'vitest';
import { MS_PER_DAY } from '@lacuna/core/fsrs/params';
import type { Card } from '@lacuna/core/db/types';
import { makeCard, makeCourse, makeExamDate, makeLesson } from './path.testFixtures';
import { progressCards, progressExams, progressPast, type ProgressSource } from './progressCards';

const now = Date.now();
const course = makeCourse({ id: 'c', name: 'Biology', examDate: now + 60 * MS_PER_DAY });
const learnt = (id: string, lesson: string, over: Partial<Card> = {}) =>
  makeCard({
    id,
    deckId: 'c',
    courseId: 'c',
    primaryLessonId: lesson,
    state: 2,
    lastReviewed: now - 2 * MS_PER_DAY,
    stability: 20,
    stabilityFast: 2,
    difficulty: 5,
    due: now + 18 * MS_PER_DAY,
    ...over,
  });
const source = (cards: Card[], over: Partial<ProgressSource> = {}): ProgressSource => ({
  course,
  lessons: [
    makeLesson({ id: 'second', courseId: 'c', name: 'Enzymes', orderIndex: 1 }),
    makeLesson({ id: 'first', courseId: 'c', name: 'Cells', orderIndex: 0 }),
    makeLesson({ id: 'extra', courseId: 'c', name: 'More', orderIndex: 2, isExtension: true }),
  ],
  cards,
  assessments: [
    makeExamDate({
      id: 'final',
      courseId: 'c',
      name: 'Final paper',
      kind: 'final',
      examDate: now + 60 * MS_PER_DAY,
    }),
    makeExamDate({
      id: 'near',
      courseId: 'c',
      name: 'Topic test',
      examDate: now + 3 * MS_PER_DAY,
      lessonIds: ['first'],
    }),
    makeExamDate({
      id: 'gone',
      courseId: 'c',
      name: 'Last test',
      examDate: now - 3 * MS_PER_DAY,
      lessonIds: ['first'],
    }),
  ],
  links: [],
  concepts: [],
  ...over,
});

describe('progressCards', () => {
  it('counts learnt cards in teaching order, leaving out new, suspended and extension ones', () => {
    const cards = progressCards(
      source([
        learnt('b', 'second'),
        learnt('a', 'first'),
        learnt('new', 'first', { state: 0 }),
        learnt('off', 'first', { suspended: true }),
        learnt('more', 'extra'),
      ]),
      now,
    );
    expect(cards.map((card) => card.id)).toEqual(['a', 'b']);
  });

  it('measures each card at its next exam, or all of them at a chosen one', () => {
    const records = source([learnt('a', 'first'), learnt('b', 'second')]);
    const [near, far] = progressCards(records, now);
    expect(near.target).toBe(now + 3 * MS_PER_DAY);
    expect(far.target).toBe(now + 60 * MS_PER_DAY);
    expect(near.recall).toBeGreaterThan(far.recall);
    const chosen = now + 30 * MS_PER_DAY;
    expect(progressCards(records, now, chosen).map((card) => card.target)).toEqual([
      chosen,
      chosen,
    ]);
  });

  it('says which are due and which were answered today', () => {
    const [due, done] = progressCards(
      source([
        learnt('a', 'first', { due: now - MS_PER_DAY }),
        learnt('b', 'second', {
          lastReviewed: now,
          history: [{ timestamp: now } as Card['history'][number]],
        }),
      ]),
      now,
    );
    expect(due).toMatchObject({ due: true, days: 0 });
    expect(done).toMatchObject({ due: false, done: true });
    expect(done.days).toBeGreaterThan(0);
  });
});

describe('progressExams', () => {
  it('lists exams still to come, nearest first, with the cards each covers', () => {
    const records = source([learnt('a', 'first'), learnt('b', 'second')]);
    const exams = progressExams(records, progressCards(records, now), now);
    expect(exams.map((exam) => [exam.name, [...exam.recall.keys()]])).toEqual([
      ['Topic test', ['a']],
      ['Final paper', ['a', 'b']],
    ]);
  });

  it('leaves out the stand-in exam of a course that has none', () => {
    const { examDate: _date, ...final } = source([]).assessments[0];
    const records = source([learnt('a', 'first')], {
      assessments: [{ ...final, schedulingMode: 'steady' }],
    });
    expect(progressExams(records, progressCards(records, now), now)).toEqual([]);
  });
});

describe('progressPast', () => {
  it('replays four weeks, ending today, with the reviews made on each day', () => {
    const records = source([learnt('a', 'first')]);
    const days = progressPast(
      [{ source: records, learnt: progressCards(records, now) }],
      [
        {
          id: 'r',
          cardId: 'a',
          courseId: 'c',
          timestamp: now - 2 * MS_PER_DAY,
          grade: 3,
          responseTimeSec: 5,
          retrievabilityAtReview: 1,
        } as never,
      ],
      now,
    );
    expect(days).toHaveLength(28);
    expect(days.map((day) => day.reviews).lastIndexOf(1)).toBe(25);
    expect(days[0].recall).toBe(0);
    expect(days[27].recall).toBeGreaterThan(0.5);
  });
});
