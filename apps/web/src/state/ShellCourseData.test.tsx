import 'fake-indexeddb/auto';
import type { ReactNode } from 'react';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { createCourse, createCourseCard, createLesson, linkCardToLesson } from '../db/repository';
import { db } from '../db/schema';
import {
  ShellCourseDataProvider,
  useCourseColours,
  useCourseDashboardData,
  useSidebarData,
} from './ShellCourseData';
import { reviewHistoryEntriesForCard } from '@lacuna/core/db/reviewHistory';
import type { ReviewLog } from '@lacuna/core/db/types';
import { createCourseAssessment, updateCourseAssessment } from '../db/assessmentRepository';
import {
  paperSpecification,
  paperSpecificationReference,
} from '../specifications/paperFixture.testFixtures';

it('uses per-Card recall instead of a final-only forecast before and after its paper', async () => {
  const day = 86_400_000;
  const now = Date.parse('2027-06-01T09:00:00Z');
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  try {
    const course = await createCourse('Science', {
      examDate: now + 20 * day,
      specificationRef: paperSpecificationReference,
      specificationData: {
        ...paperSpecification,
        papers: paperSpecification.papers.map((paper) =>
          paper.id === 'paper-2' ? { ...paper, pointIds: ['enzymes'] } : paper,
        ),
      },
    });
    const legacy = await createCourse('Legacy', { examDate: now + 20 * day });
    const card = await createCourseCard(course.id, 'front_back', 'Cells', 'A unit of life');
    await db.cards.update(card.id, {
      stability: 10,
      stabilityFast: 2,
      difficulty: 5,
      lastReviewed: now,
      state: 2,
      reps: 1,
    });
    await db.concepts.update(card.conceptId, { specificationPointIds: ['example-science:cells'] });
    const final = (await db.courseAssessments.where('courseId').equals(course.id).first())!;
    await updateCourseAssessment(final.id, {
      coverageMode: 'specification',
      specificationPaperId: 'paper-2',
    });
    await createCourseAssessment(course.id, 'First paper', now + 10 * day, {
      coverageMode: 'specification',
      specificationPaperId: 'paper-1',
      afterLessonId: null,
    });
    const { result, unmount } = renderHook(
      () => ({ sidebar: useSidebarData(), dashboard: useCourseDashboardData() }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <ShellCourseDataProvider includeDashboard>{children}</ShellCourseDataProvider>
        ),
      },
    );
    try {
      await waitFor(() =>
        expect(result.current.sidebar?.summaries[course.id].mastery).toBeCloseTo(
          0.9072670542778423,
          12,
        ),
      );
      expect(result.current.sidebar?.forecasts[course.id]).toBeUndefined();
      expect(result.current.dashboard?.forecasts[course.id]).toBeUndefined();
      expect(result.current.sidebar?.forecasts[legacy.id]).toBeDefined();
      clock.mockReturnValue(now + 15 * day);
      await db.courses.update(course.id, { name: 'Science after the first paper' });
      await waitFor(() =>
        expect(result.current.sidebar?.summaries[course.id].mastery).toBeLessThan(0.9),
      );
      expect(result.current.sidebar?.forecasts[course.id]).toBeUndefined();
    } finally {
      unmount();
    }
  } finally {
    clock.mockRestore();
  }
});

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
});

it('retains shared card reads across Today navigation while dashboard supplements stay live', async () => {
  const course = await createCourse('Navigation');
  const card = await createCourseCard(course.id, 'front_back', 'Front', 'Back');
  const reads = vi.spyOn(db.cards, 'toArray');
  const performance = vi.spyOn(db.schedulingPerformance, 'bulkGet');
  let sidebar: ReturnType<typeof useSidebarData>;
  let dashboard: ReturnType<typeof useCourseDashboardData>;
  function Consumer() {
    sidebar = useSidebarData();
    dashboard = useCourseDashboardData();
    return null;
  }
  const view = (includeDashboard: boolean) => (
    <ShellCourseDataProvider includeDashboard={includeDashboard}>
      <Consumer />
    </ShellCourseDataProvider>
  );
  const { rerender, unmount } = render(view(true));
  try {
    await waitFor(() => expect(dashboard?.allCards).toHaveLength(1));
    const firstSidebar = sidebar;
    expect(reads).toHaveBeenCalledTimes(1);
    expect(performance).toHaveBeenCalledTimes(1);
    vi.useFakeTimers();
    try {
      rerender(view(false));
      const outsideSidebar = sidebar;
      expect(dashboard).toBeUndefined();
      await act(() => vi.advanceTimersByTimeAsync(0));
      // Retiring the dashboard live query must not publish a second sidebar.
      expect(sidebar).toBe(outsideSidebar);
    } finally {
      vi.useRealTimers();
    }
    rerender(view(true));
    await waitFor(() => expect(dashboard?.allCards).toHaveLength(1));
    expect(reads).toHaveBeenCalledTimes(1);
    expect(performance).toHaveBeenCalledTimes(1);
    expect(sidebar?.courses).toBe(firstSidebar?.courses);
    await db.coursePerformance.update(course.id, {
      runningMeanResponseTime: 30,
      totalCorrectReviews: 5,
    });
    await waitFor(() => expect(dashboard?.stats.forecast[0].minutes).toBe(0.5));
    expect(reads).toHaveBeenCalledTimes(1);
    await db.cards.update(card.id, { suspended: true });
    await waitFor(() => expect(dashboard?.allCards[0].suspended).toBe(true));
    expect(reads).toHaveBeenCalledTimes(2);
  } finally {
    unmount();
    reads.mockRestore();
    performance.mockRestore();
  }
});

it('refreshes due counts on Today re-entry without rereading shared Cards', async () => {
  const now = Date.now();
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  const reads = vi.spyOn(db.cards, 'toArray');
  let sidebar: ReturnType<typeof useSidebarData>;
  let dashboard: ReturnType<typeof useCourseDashboardData>;
  function Consumer() {
    sidebar = useSidebarData();
    dashboard = useCourseDashboardData();
    return null;
  }
  const view = (includeDashboard: boolean) => (
    <ShellCourseDataProvider includeDashboard={includeDashboard}>
      <Consumer />
    </ShellCourseDataProvider>
  );
  try {
    const course = await createCourse('Due soon');
    const card = await createCourseCard(course.id, 'front_back', 'Front', 'Back');
    await db.cards.update(card.id, {
      state: 2,
      lastReviewed: now - 86_400_000,
      stability: 10,
      stabilityFast: 2,
      difficulty: 5,
      due: now + 1000,
    });
    const { rerender, unmount } = render(view(true));
    try {
      await waitFor(() => expect(dashboard?.summaries[course.id].eligible).toBe(0));
      expect(sidebar?.summaries[course.id].eligible).toBe(0);
      rerender(view(false));
      await waitFor(() => expect(dashboard).toBeUndefined());
      clock.mockReturnValue(now + 2000);
      rerender(view(true));
      await waitFor(() => expect(dashboard?.summaries[course.id].eligible).toBe(1), {
        timeout: 1000,
      });
      expect(sidebar?.summaries[course.id].eligible).toBe(1);
      expect(reads).toHaveBeenCalledTimes(1);
    } finally {
      unmount();
    }
  } finally {
    reads.mockRestore();
    clock.mockRestore();
  }
});

it('keeps activity and new-card caps correct without reading full review records', async () => {
  const now = new Date(2026, 8, 6, 12).getTime();
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  try {
    const course = await createCourse('Activity');
    await db.courses.update(course.id, { newCardsPerDay: 1, maxReviewsPerDay: 1 });
    const introduced = await createCourseCard(course.id, 'front_back', 'Introduced', 'Answer');
    const due = await createCourseCard(course.id, 'front_back', 'Due', 'Answer');
    await createCourseCard(course.id, 'front_back', 'New', 'Answer');
    const review = (timestamp: number): ReviewLog => ({
      timestamp,
      grade: 3,
      responseTimeSec: 2,
      distracted: false,
      stabilityBefore: null,
      stabilityAfter: 2,
      difficultyBefore: null,
      difficultyAfter: 5,
      retrievabilityAtReview: null,
    });
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    await db.reviewHistory.bulkAdd([
      ...reviewHistoryEntriesForCard({ ...introduced, history: [review(now)] }),
      ...reviewHistoryEntriesForCard({
        ...due,
        history: [review(yesterday.getTime()), review(now)],
      }),
    ]);
    await db.cards.update(introduced.id, { state: 2, lastReviewed: now, due: now + 86_400_000 });
    await db.cards.update(due.id, { state: 2, lastReviewed: now, due: now - 1 });
    const reading = vi.fn((value) => value);
    db.reviewHistory.hook('reading', reading);
    try {
      const { result, unmount } = renderHook(
        () => ({
          sidebar: useSidebarData(),
          dashboard: useCourseDashboardData(),
        }),
        {
          wrapper: ({ children }: { children: ReactNode }) => (
            <ShellCourseDataProvider includeDashboard>{children}</ShellCourseDataProvider>
          ),
        },
      );
      await waitFor(() => expect(result.current.dashboard?.stats.reviewedToday).toBe(2));
      expect(result.current.dashboard?.stats.streak).toBe(2);
      expect(result.current.dashboard?.stats.forecast[0]).toMatchObject({
        dueCount: 1,
        newCount: 0,
      });
      expect(result.current.sidebar?.summaries[course.id].eligible).toBe(1);
      expect(result.current.dashboard?.summaries[course.id].reviewedTodayCount).toBe(2);
      expect(reading).not.toHaveBeenCalled();
      unmount();
    } finally {
      db.reviewHistory.hook('reading').unsubscribe(reading);
    }
  } finally {
    clock.mockRestore();
  }
});

it('batches scheduling performance across courses and retains only derived navigation data', async () => {
  const first = await createCourse('Biology');
  const second = await createCourse('Chemistry');
  const a = await createCourseCard(first.id, 'front_back', 'Cell', 'Unit of life');
  const b = await createCourseCard(second.id, 'front_back', 'Atom', 'Element unit');
  const performance = vi.spyOn(db.schedulingPerformance, 'bulkGet');
  const supplements = [
    db.lessonCards,
    db.lessonCardExposures,
    db.lessonCompletions,
    db.coursePerformance,
  ].map((table) => vi.spyOn(table, 'toArray'));
  const { result } = renderHook(
    () => ({ sidebar: useSidebarData(), dashboard: useCourseDashboardData() }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <ShellCourseDataProvider>{children}</ShellCourseDataProvider>
      ),
    },
  );
  await waitFor(() => expect(result.current.sidebar?.courses).toHaveLength(2));
  expect(performance).toHaveBeenCalledTimes(1);
  expect(performance.mock.calls[0][0]).toEqual(
    expect.arrayContaining([a.schedulingUnitId, b.schedulingUnitId]),
  );
  expect(result.current.dashboard).toBeUndefined();
  expect(Object.keys(result.current.sidebar!).sort()).toEqual([
    'bars',
    'courses',
    'forecasts',
    'lessons',
    'stats',
    'summaries',
  ]);
  for (const query of supplements) expect(query).not.toHaveBeenCalled();
});

it('assigns colours from all active courses and updates membership in creation order, archived or not', async () => {
  const original = await createCourse('Original');
  const final = (await db.courseAssessments.where('courseId').equals(original.id).toArray())[0];
  await db.courses.clear();
  await db.courseAssessments.clear();
  await db.courseAssessments.bulkPut(
    ['a', 'b', 'c'].map((courseId) => ({
      ...final,
      id: `${courseId}-final`,
      courseId,
    })),
  );
  await db.courses.bulkPut([
    { ...original, id: 'c', name: 'First', createdAt: 1 },
    { ...original, id: 'a', name: 'Last', createdAt: 3 },
    { ...original, id: 'b', archived: true, createdAt: 2 },
  ]);
  const { result } = renderHook(useCourseColours, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ShellCourseDataProvider>{children}</ShellCourseDataProvider>
    ),
  });
  await waitFor(() =>
    expect([...result.current]).toEqual([
      ['c', 'hsl(var(--series-1))'],
      ['b', 'hsl(var(--series-2))'],
      ['a', 'hsl(var(--series-3))'],
    ]),
  );
  const previous = result.current;
  const colours = new Map(previous);
  await db.courses.update('a', { name: 'Renamed' });
  await waitFor(() => expect(result.current).not.toBe(previous));
  expect(result.current).toEqual(colours);
  const renamed = result.current;
  await db.courses.update('b', { archived: false });
  await waitFor(() => expect(result.current).not.toBe(renamed));
  expect(result.current).toEqual(colours);
});

it('recomputes Today summaries when explicit lesson links place cards under a checkpoint', async () => {
  const day = 86_400_000;
  const now = Date.parse('2027-06-01T09:00:00Z');
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  try {
    const course = await createCourse('Chemistry', { examDate: now + 90 * day });
    const covered = await createLesson(course.id, 'Bonding');
    const later = await createLesson(course.id, 'Polymers');
    await createCourseAssessment(course.id, 'Midterm', now + 10 * day, {
      afterLessonId: covered.id,
    });
    const card = await createCourseCard(course.id, 'front_back', 'Covalent bond', 'Shared pair');
    await db.cards.update(card.id, {
      primaryLessonId: later.id,
      state: 2,
      reps: 3,
      stability: 30,
      stabilityFast: 30,
      difficulty: 5,
      lastReviewed: now - day,
      due: now + 29 * day,
    });
    await linkCardToLesson(covered.id, card.id);

    const { result } = renderHook(
      () => ({ sidebar: useSidebarData(), dashboard: useCourseDashboardData() }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <ShellCourseDataProvider includeDashboard>{children}</ShellCourseDataProvider>
        ),
      },
    );
    await waitFor(() => expect(result.current.dashboard?.summaries[course.id]).toBeDefined());
    const sidebarSummary = result.current.sidebar!.summaries[course.id];
    const dashboardSummary = result.current.dashboard!.summaries[course.id];
    // The linked card's earlier checkpoint horizon yields higher recall than the 90-day final.
    expect(dashboardSummary.mastery!).toBeGreaterThan(sidebarSummary.mastery! + 0.05);
    expect(dashboardSummary.examPracticeEligible).toBe(0);
  } finally {
    clock.mockRestore();
  }
});

it('retains the last Today and sidebar snapshot across AppShell unmount and revalidates live', async () => {
  const course = await createCourse('Physics');
  await createCourseCard(course.id, 'front_back', 'Force', 'Mass times acceleration');
  let sidebar: ReturnType<typeof useSidebarData>;
  let dashboard: ReturnType<typeof useCourseDashboardData>;
  function Consumer() {
    sidebar = useSidebarData();
    dashboard = useCourseDashboardData();
    return null;
  }

  const first = render(
    <ShellCourseDataProvider includeDashboard>
      <Consumer />
    </ShellCourseDataProvider>,
  );
  await waitFor(() => expect(dashboard?.courses.map((c) => c.name)).toEqual(['Physics']));
  expect(sidebar?.courses.map((c) => c.name)).toEqual(['Physics']);
  first.unmount();

  await db.courses.update(course.id, { name: 'Astrophysics' });

  const returnToToday = render(
    <ShellCourseDataProvider includeDashboard>
      <Consumer />
    </ShellCourseDataProvider>,
  );
  try {
    // Returning from full-screen Study renders the retained snapshot on frame 1 without blanking.
    expect(sidebar?.courses.map((c) => c.name)).toEqual(['Physics']);
    expect(dashboard?.courses.map((c) => c.name)).toEqual(['Physics']);
    await waitFor(() => expect(dashboard?.courses.map((c) => c.name)).toEqual(['Astrophysics']));
    expect(sidebar?.courses.map((c) => c.name)).toEqual(['Astrophysics']);
  } finally {
    returnToToday.unmount();
  }

  const outsideToday = render(
    <ShellCourseDataProvider includeDashboard={false}>
      <Consumer />
    </ShellCourseDataProvider>,
  );
  try {
    expect(sidebar?.courses.map((c) => c.name)).toEqual(['Astrophysics']);
    expect(dashboard).toBeUndefined();
  } finally {
    outsideToday.unmount();
  }
});

it('keeps following changes after a refresh was held back for a card animation', async () => {
  const course = await createCourse('Session');
  const card = await createCourseCard(course.id, 'front_back', 'Front', 'Back');
  const { result, unmount } = renderHook(() => useSidebarData(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ShellCourseDataProvider deferMs={20}>{children}</ShellCourseDataProvider>
    ),
  });
  try {
    await waitFor(() => expect(result.current?.bars[course.id]).toHaveLength(0));
    for (let round = 0; round < 3; round += 1) {
      await db.cards.update(card.id, {
        state: 2,
        stability: 10,
        stabilityFast: 2,
        difficulty: 5,
        lastReviewed: Date.now(),
        due: Date.now() - 1000,
        updatedAt: Date.now() + round,
      });
      await waitFor(() => expect(result.current?.bars[course.id]).toHaveLength(1));
      await db.cards.update(card.id, { suspended: true });
      await waitFor(() => expect(result.current?.bars[course.id]).toHaveLength(0));
      await db.cards.update(card.id, { suspended: false });
      await waitFor(() => expect(result.current?.bars[course.id]).toHaveLength(1));
      await db.cards.update(card.id, { state: 0, due: null });
      await waitFor(() => expect(result.current?.bars[course.id]).toHaveLength(0));
      // Tables read after the first awaits must stay followed too.
      await db.courses.update(course.id, { name: `Session ${round}` });
      await waitFor(() => expect(result.current?.courses[0].name).toBe(`Session ${round}`));
      await db.reviewActivity.put({ cardId: card.id, timestamps: [Date.now()] } as never);
      await waitFor(() => expect(result.current?.stats.reviewedToday).toBe(1));
      await db.reviewActivity.clear();
      await waitFor(() => expect(result.current?.stats.reviewedToday).toBe(0));
    }
  } finally {
    unmount();
  }
});
