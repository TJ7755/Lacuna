import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useToday } from './useTodayRows';

const DAY = 86_400_000;
const shell = vi.hoisted(() => ({ data: undefined as unknown, pending: new Set<string>() }));
vi.mock('../../state/ShellCourseData', () => ({ useOptionalSidebarData: () => shell.data }));
vi.mock('../../state/useCourseData', () => ({ usePendingUpdateCourseIds: () => shell.pending }));

interface Entry {
  due?: number;
  exam?: number;
  archived?: boolean;
  /** Whole-day forecast: its minutes over this many cards. */
  minutes?: number;
  cards?: number;
}
function show(entries: Record<string, Entry>, reviewedToday = 0) {
  const each = Object.entries(entries);
  shell.data = {
    courses: each.map(([id, { exam, archived }]) => ({
      id,
      name: id,
      archived,
      examDate: exam === undefined ? undefined : Date.now() + exam * DAY,
    })),
    summaries: Object.fromEntries(
      each.map(([id, { due = 0 }]) => [
        id,
        { cardCount: 9, eligible: due, reviewedTodayCount: 0, lessonCount: 1 },
      ]),
    ),
    bars: {},
    stats: {
      reviewedToday,
      forecast: [
        {
          byDeck: each.map(([id, { due = 0, minutes = 0, cards = due }]) => ({
            sourceId: id,
            minutes,
            dueCount: cards,
            newCount: 0,
          })),
        },
      ],
    },
  };
  return renderHook(useToday).result.current;
}
beforeEach(() => {
  shell.data = undefined;
  shell.pending = new Set();
});

it('is undefined until the courses have loaded', () => {
  expect(renderHook(useToday).result.current).toBeUndefined();
});

it('puts the nearest exam first, then the larger workload, with passed exams last among equals', () => {
  const today = show({
    'none-small': { due: 1 },
    far: { due: 20, exam: 30 },
    'none-big': { due: 9 },
    near: { due: 2, exam: 3 },
    past: { due: 5, exam: -1 },
  });
  expect(today!.rows.map((row) => row.id)).toEqual([
    'near',
    'far',
    'none-big',
    'past',
    'none-small',
  ]);
});

it('totals the time for due cards alone and leaves archived courses out', () => {
  const today = show({
    // 30 minutes covers ten cards today, and only two are due now.
    a: { due: 2, minutes: 30, cards: 10 },
    b: { due: 5, minutes: 4 },
    gone: { due: 9, minutes: 60, archived: true },
  });
  expect(today!.rows.map((row) => row.id).sort()).toEqual(['a', 'b']);
  expect(today!.minutes).toBe(10);
});

it('never calls due work zero minutes, or gives a time to nothing', () => {
  expect(show({ a: { due: 2, minutes: 0.2 } })!.minutes).toBe(1);
  expect(show({ a: { minutes: 12, cards: 4 } }, 3)).toMatchObject({ minutes: 0, studied: true });
});

it('marks a course with an update waiting', () => {
  shell.pending = new Set(['a']);
  expect(show({ a: {}, b: {} })!.rows.map((row) => [row.id, row.hasPendingUpdate])).toEqual([
    ['a', true],
    ['b', false],
  ]);
});
