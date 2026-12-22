import { describe, expect, it } from 'vitest';
import type { ProgressCard } from '../../course/progressCards';
import type { PlanInput } from './chart';
import { planProgress } from './plan';

const NOW = Date.UTC(2026, 11, 22, 12);
const card = (id: string, lessonId: string): ProgressCard => ({
  id,
  courseId: 'biology',
  lessonId,
  front: id,
  recall: 0.8,
  due: false,
  done: false,
  practise: true,
  days: 3,
});
const cards = [card('a1', 'a'), card('a2', 'a'), card('b1', 'b')];
const lessons = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: String.fromCharCode(97 + index),
    name: `Lesson ${index + 1}`,
  }));

const cover = (inside: string[], count = 2, over: Partial<PlanInput> = {}) => {
  const chosen = new Set(inside);
  const mine = new Set(cards.filter((c) => chosen.has(c.lessonId!)).map((c) => c.id));
  return planProgress({
    view: 'groups',
    single: true,
    courses: [
      {
        id: 'biology',
        name: 'Biology',
        hue: 'blue',
        lessons: lessons(count),
        cards: cards.filter((c) => mine.has(c.id)),
        exams: [],
      },
    ],
    exam: { editable: true, lessons: chosen, cards: mine, measured: cards },
    secondsPerCard: 10,
    now: NOW,
    w: 760,
    h: 320,
    ...over,
  });
};

describe('an exam’s lessons', () => {
  it('keeps every card’s bar and stands the lessons left out below the rest', () => {
    const { marks, labels } = cover(['a']);
    expect(marks.map((mark) => mark.key).sort()).toEqual(['a1', 'a2', 'b1']);
    expect(labels.map(({ lesson, on }) => [lesson, on])).toEqual([
      ['a', true],
      ['b', false],
    ]);
    expect(labels[1].y).toBeGreaterThan(labels[0].y);
  });

  it('keeps the spot for a lesson in its place in the list when it moves', () => {
    expect(cover(['a']).spots.map((spot) => spot.lesson)).toEqual(['a', 'b']);
    expect(cover(['b']).spots.map((spot) => spot.lesson)).toEqual(['a', 'b']);
  });

  it('says that the last lesson has to stay', () => {
    expect(cover(['a']).spots[0].detail).toContain('at least one lesson');
    expect(cover(['a', 'b']).spots[0].detail).toContain('Remove lesson');
  });

  it('gives a long list the height it needs, with a place for each lesson', () => {
    const plan = cover(['a'], 26, { w: 340, h: 200 });
    expect(plan.tall).toBeGreaterThan(200);
    expect(new Set(plan.spots.map((spot) => `${spot.x} ${spot.y}`)).size).toBe(26);
    for (const label of plan.labels) expect(label.x + label.w).toBeLessThanOrEqual(341);
  });
});

describe('the calendar', () => {
  const calendar = (over: Partial<PlanInput['dates']> = {}, w = 760) =>
    cover(['a'], 2, {
      view: 'date',
      w,
      h: 400,
      dates: {
        from: 0,
        today: '2026-12-22',
        chosen: '2027-01-14',
        taken: new Map([['2027-01-20', [{ name: 'Physics, Paper 1', hue: 'red' }]]]),
        recallOn: () => 0.7,
        ...over,
      },
    });

  it('offers only today and later', () => {
    const { spots } = calendar();
    expect(spots[0].day).toBe('2026-12-22');
    expect(spots[0].detail).toBe('Today');
  });

  it('marks the exam’s day and names an exam already on another', () => {
    const { marks, spots } = calendar();
    expect(marks.filter((mark) => mark.tone === 'due')).toHaveLength(1);
    expect(spots.find((spot) => spot.day === '2027-01-20')?.detail).toContain('Physics, Paper 1');
  });

  it('works out recall only for a day that is read', () => {
    let asked = 0;
    const { spots } = calendar({ chosen: undefined, recallOn: () => (asked++, 0.7) });
    expect(asked).toBe(0);
    expect(spots[3].name).toBe('70% on Friday 25 December');
  });

  it('shows one month at a time on a phone', () => {
    const months = calendar({}, 340).labels.filter(
      (label) => label.strong && !/^\d/.test(label.text),
    );
    expect(months.map((label) => label.text)).toEqual(['December']);
  });
});
