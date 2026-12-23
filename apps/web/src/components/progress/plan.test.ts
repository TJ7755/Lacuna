import { describe, expect, it } from 'vitest';
import type { ProgressCard } from '../../course/progressCards';
import type { PlanInput, ProgressCourse, ProgressTopic, ProgressView } from './chart';
import { planProgress } from './plan';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 22, 12);

const card = (index: number, over: Partial<ProgressCard> = {}): ProgressCard => ({
  id: `card-${index}`,
  courseId: 'biology',
  lessonId: index % 2 ? 'cells' : 'enzymes',
  front: `Front ${index}`,
  recall: 0.5 + (index % 40) / 100,
  due: false,
  done: false,
  practise: true,
  days: index % 20,
  ...over,
});

const course = (cards: ProgressCard[], over: Partial<ProgressCourse> = {}): ProgressCourse => ({
  id: 'biology',
  name: 'Biology',
  hue: 'blue',
  lessons: [
    { id: 'cells', name: 'Cells' },
    { id: 'enzymes', name: 'Enzymes' },
  ],
  cards,
  exams: [],
  ...over,
});

const plan = (view: ProgressView, courses: ProgressCourse[], over: Partial<PlanInput> = {}) =>
  planProgress({
    view,
    courses,
    single: courses.length === 1,
    secondsPerCard: 10,
    now: NOW,
    w: 760,
    h: 320,
    ...over,
  });

const exam = (cards: ProgressCard[]) => ({
  id: 'final',
  courseId: 'biology',
  name: 'Final paper',
  date: NOW + 30 * DAY,
  recall: new Map(cards.map((item) => [item.id, item.recall])),
});

const deck = (count: number) => Array.from({ length: count }, (_, index) => card(index));
const past = Array.from({ length: 28 }, (_, index) => ({
  day: NOW - (27 - index) * DAY,
  recall: index / 30,
  reviews: index % 3,
  seconds: (index % 3) * 60,
}));

describe('planProgress', () => {
  it.each(['groups', 'exams', 'weakest', 'coming', 'month'] as const)(
    'keeps every bar of the %s view inside the chart, once each',
    (view) => {
      for (const count of [1, 42, 2_208])
        for (const [w, h] of [
          [760, 320],
          [350, 160],
        ]) {
          const { marks } = plan(view, [course(deck(count), { exams: [exam(deck(count))] })], {
            past,
            w,
            h,
          });
          expect(marks.length).toBeGreaterThan(0);
          expect(new Set(marks.map((mark) => mark.key)).size).toBe(marks.length);
          for (const mark of marks) {
            expect(mark.x).toBeGreaterThanOrEqual(-0.01);
            expect(mark.x + mark.w).toBeLessThanOrEqual(w + 0.01);
            expect(mark.y).toBeGreaterThanOrEqual(-0.01);
            expect(mark.y + mark.h).toBeLessThanOrEqual(h + 0.01);
            expect(mark.w).toBeGreaterThan(0);
          }
        }
    },
  );

  it('draws one bar for each card by lesson, coloured by what it needs', () => {
    const { marks, spots } = plan('groups', [
      course([
        card(1, { due: true }),
        card(2, { done: true }),
        card(4, { done: true, due: true }),
        card(3),
      ]),
    ]);
    const tones = Object.fromEntries(marks.map((mark) => [mark.key, mark.tone]));
    expect(tones).toEqual({ 'card-1': 'due', 'card-2': 'done', 'card-3': 'rest', 'card-4': 'due' });
    expect(spots.map((spot) => [spot.name, spot.to])).toEqual([
      ['Cells', '/course/biology/lesson/cells'],
      ['Enzymes', '/course/biology/lesson/enzymes'],
    ]);
  });

  it('gives cards whose lesson has gone a group of their own', () => {
    const { spots } = plan('groups', [course([card(1), card(2, { lessonId: 'deleted' })])]);
    expect(spots.at(-1)).toMatchObject({ name: 'Other cards', to: '/course/biology/cards' });
  });

  it('names a date only when every card shares it', () => {
    const on = (day: number) => ({ target: NOW + day * DAY, recall: 0.9 });
    expect(plan('groups', [course([card(1, on(9)), card(2, on(9))])]).name).toBe('90% on 31 Dec');
    expect(plan('groups', [course([card(1, on(9)), card(2, on(30))])]).name).toBe(
      '90% by exam day',
    );
    expect(plan('groups', [course([card(1, { recall: 0.9 })])]).name).toBe('90% now');
  });

  it('orders the weakest first and picks out ten', () => {
    const { marks, name } = plan('weakest', [course(deck(30))]);
    expect(marks[0].key).toBe('card-0');
    expect(marks.filter((mark) => mark.tone === 'due')).toHaveLength(10);
    expect(name).toBe('55% for the weakest 10');
  });

  it('stacks cards on the day they come round, with the far ones last', () => {
    const { spots, name } = plan('coming', [
      course([card(1, { days: 0 }), card(2, { days: 6 }), card(3, { days: 200 })]),
    ]);
    expect(spots).toHaveLength(14);
    expect([...spots[0].keys!]).toEqual(['card-1']);
    expect([...spots[6].keys!]).toEqual(['card-2']);
    expect(spots[13].name).toBe('Later');
    expect([...spots[13].keys!]).toEqual(['card-3']);
    expect(name).toBe('2 cards this week');
  });

  it('gives every course a row that opens its own Progress', () => {
    const { spots, marks } = plan('groups', [
      course(deck(4)),
      course([card(9, { courseId: 'spanish' })], { id: 'spanish', name: 'Spanish' }),
    ]);
    expect(marks).toHaveLength(5);
    expect(spots.map((spot) => spot.to)).toEqual([
      '/course/biology/analytics',
      '/course/spanish/analytics',
    ]);
  });

  it('sums a month of reviews and the time they took', () => {
    const { detail, spots } = plan('month', [course(deck(42))], { past });
    expect(detail).toBe('27 reviews, 27 min');
    expect(spots.at(-1)?.detail).toBe('Today. No reviews');
  });

  describe('topics', () => {
    const topic = (id: string, cards: string[], children: ProgressTopic[] = []): ProgressTopic => ({
      id,
      name: id,
      cards: new Set(cards),
      dropped: id === 'Cells',
      children,
    });
    const membranes = topic('Membranes', ['card-0']);
    const cells = topic('Cells', ['card-0', 'card-1'], [membranes, topic('Nuclei', ['card-9'])]);
    const parts = [cells, topic('Ecology', ['card-1', 'card-2'])];
    const cards = deck(4);

    it('puts every card with its first topic and names what is left', () => {
      const { spots, marks } = plan('topics', [course(cards)], { topics: { parts } });
      expect(marks).toHaveLength(4);
      expect(spots.map((spot) => spot.name)).toEqual(['Cells', 'Ecology', 'Other cards']);
      expect(spots[0].topic).toBe('Cells');
      expect(spots[0].detail).toMatch(/Marks lost in questions$/);
      expect([...spots[1].keys!]).toEqual(['card-1', 'card-2']);
    });

    it('goes into a topic, whose parts lead to studying them', () => {
      const { name, spots } = plan('topics', [course(cards)], {
        topics: { parts: cells.children, of: cells, study: ({ id }) => `/study/${id}` },
      });
      expect(name).toBe('Cells');
      expect(spots.map((spot) => [spot.name, spot.to, spot.detail])).toEqual([
        ['Membranes', '/study/Membranes', '50% now'],
        ['Nuclei', '/study/Nuclei', 'Not learnt yet'],
        ['Other cards', undefined, '51% now'],
      ]);
    });
  });
});
