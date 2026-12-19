import 'fake-indexeddb/auto';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LazyMotion, domAnimation } from 'motion/react';
import { ToastProvider } from '../components/ui/Toast';
import { createCourse, createLesson, createLessonCard } from '../db/repository';
import { db } from '../db/schema';
import { ThemeProvider } from '../state/ThemeContext';
import { AccentProvider } from '../state/AccentContext';
import type * as MotionSpeedModule from '../state/motionSpeed';
import type * as CourseStudyFlowModule from '../state/useCourseStudyFlow';
import * as sessionLoadingModule from './learn/sessionLoading';
import * as sessionPoolModule from './learn/sessionPool';
import * as reviewHistoryReadModule from '../db/reviewHistoryRead';
import { LearnMode } from './LearnMode';
import { CourseStudyFlow } from './CourseStudyFlow';

vi.mock('motion/mini', () => ({ animate: vi.fn(() => ({ stop: vi.fn() })) }));

let motionMultiplier = 0;
let holdPlanner = false;

vi.mock('../state/useCourseStudyFlow', async (importOriginal) => {
  const actual = await importOriginal<typeof CourseStudyFlowModule>();
  return {
    ...actual,
    useCourseStudyFlow: (...args: Parameters<typeof actual.useCourseStudyFlow>) => {
      const flow = actual.useCourseStudyFlow(...args);
      return holdPlanner && (args[1] ?? 0) > 0 ? undefined : flow;
    },
  };
});

vi.mock('../state/motionSpeed', async (importOriginal) => ({
  ...(await importOriginal<typeof MotionSpeedModule>()),
  speedMultiplier: () => motionMultiplier,
}));

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
  localStorage.clear();
  motionMultiplier = 0;
  holdPlanner = false;
});

async function dueCourse(count = 1) {
  const course = await createCourse('Report continuation', { learnFirst: false });
  const lesson = await createLesson(course.id, 'Current lesson');
  for (let index = 0; index < count; index += 1) {
    const card = await createLessonCard(
      course.id,
      lesson.id,
      'front_back',
      `Question ${index + 1}`,
      'Answer',
    );
    await db.cards.update(card.id, {
      state: 2,
      stability: 0.1,
      stabilityFast: null,
      difficulty: 5,
      reps: 5,
      lastReviewed: Date.now() - 86_400_000,
      due: Date.now() - 1,
    });
  }
  return course;
}

async function answerManually() {
  fireEvent.click(await screen.findByText(/^show answer$/i, { selector: 'button' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Yes' }));
}

describe('embedded report continuation', () => {
  it.each([
    { reviews: 12, segmented: true },
    { reviews: 100, segmented: false },
  ])(
    'keeps reviewing a pool of $reviews cards without a hand-off',
    async ({ reviews, segmented }) => {
      const course = await dueCourse(reviews);
      render(
        <LazyMotion features={domAnimation}>
          <ThemeProvider>
            <AccentProvider>
              <ToastProvider>
                <MemoryRouter initialEntries={[`/course/${course.id}/study`]}>
                  <Routes>
                    <Route path="/course/:courseId/study" element={<CourseStudyFlow />} />
                  </Routes>
                </MemoryRouter>
              </ToastProvider>
            </AccentProvider>
          </ThemeProvider>
        </LazyMotion>,
      );
      const progress = await screen.findByRole('progressbar', { name: 'Session progress' });
      expect(progress.querySelectorAll('[data-session-card-status]')).toHaveLength(
        segmented ? reviews : 0,
      );
      for (let index = 0; index < 10; index += 1) {
        await answerManually();
        await waitFor(async () => expect(await db.reviewHistory.count()).toBe(index + 1));
      }
      await screen.findByText(/^show answer$/i, { selector: 'button' }, { timeout: 1500 });
      expect(screen.getByRole('progressbar', { name: 'Session progress' })).toBe(progress);
      expect(progress).toHaveAttribute('aria-valuetext', `10 of ${reviews} reviews complete`);
      expect(await db.reviewHistory.count()).toBe(10);
    },
  );

  it('hands a real due-review Learn session back to CourseStudyFlow', async () => {
    motionMultiplier = 1;
    holdPlanner = true;
    const course = await dueCourse();
    const reports: string[] = [];
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (!(node instanceof Element)) continue;
          const report = node.matches('main[aria-label="Session report"]')
            ? node
            : node.querySelector('main[aria-label="Session report"]');
          if (report) reports.push(report.querySelector('h1')?.textContent ?? 'Session report');
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const flow = () => (
      <LazyMotion features={domAnimation}>
        <ThemeProvider>
          <AccentProvider>
            <ToastProvider>
              <MemoryRouter initialEntries={[`/course/${course.id}/study?review=due`]}>
                <Routes>
                  <Route path="/course/:courseId/study" element={<CourseStudyFlow />} />
                </Routes>
              </MemoryRouter>
            </ToastProvider>
          </AccentProvider>
        </ThemeProvider>
      </LazyMotion>
    );
    const view = render(flow());
    await answerManually();
    // The post-step IndexedDB read can outlast both exit animations. The
    // completed Learn instance must not substitute its standalone report.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    expect(reports).toEqual([]);
    holdPlanner = false;
    view.rerender(flow());
    await screen.findByRole('button', { name: 'Finish for now' });
    expect(screen.queryByRole('main', { name: 'Session report' })).not.toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('[data-study-entrance]')).toBeNull());
    observer.disconnect();
    expect(reports).toEqual([]);
    expect(await db.reviewHistory.count()).toBe(1);
  });

  it('requests advancement from a retained confirmed report without committing again', async () => {
    const course = await dueCourse();
    const onStepFinished = vi.fn();
    render(
      <ThemeProvider>
        <AccentProvider>
          <ToastProvider>
            <MemoryRouter>
              <LearnMode
                request={{ kind: 'practice', courseId: course.id, mode: 'recurring' }}
                onStepFinished={onStepFinished}
              />
            </MemoryRouter>
          </ToastProvider>
        </AccentProvider>
      </ThemeProvider>,
    );
    await answerManually();
    await waitFor(() => expect(onStepFinished).toHaveBeenCalledOnce());
    await screen.findByRole('heading', { name: 'Goal reached.' });
    expect(screen.queryByRole('button', { name: 'Undo last answer' })).not.toBeInTheDocument();
    const before = await Promise.all([
      db.cards.toArray(),
      db.reviewHistory.toArray(),
      db.lessons.toArray(),
      db.practiceMilestones.toArray(),
      db.coursePerformance.toArray(),
    ]);
    const summary = onStepFinished.mock.calls[0][0];
    onStepFinished.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(onStepFinished).toHaveBeenCalledExactlyOnceWith(summary));
    expect(
      await Promise.all([
        db.cards.toArray(),
        db.reviewHistory.toArray(),
        db.lessons.toArray(),
        db.practiceMilestones.toArray(),
        db.coursePerformance.toArray(),
      ]),
    ).toEqual(before);
  });

  it('continues across two quiet Card practice steps in place and preserves Undo for the previous card', async () => {
    const course = await createCourse('Contiguous practice', {
      learnFirst: true,
      unlockMode: 'semi-linear',
    });
    const l1 = await createLesson(course.id, 'Lesson 1');
    const l2 = await createLesson(course.id, 'Lesson 2');
    await db.courses.update(course.id, { studyStartLessonId: l2.id });
    const dueCard = await createLessonCard(course.id, l2.id, 'front_back', 'Due question', 'Ans 1');
    const catchUpCard = await createLessonCard(
      course.id,
      l1.id,
      'front_back',
      'Catch-up question',
      'Ans 2',
    );
    await db.lessonCardExposures.add({
      lessonId: l2.id,
      cardId: dueCard.id,
      taughtAt: Date.now() - 86_400_000,
      updatedAt: Date.now() - 86_400_000,
    });
    await db.cards.update(dueCard.id, {
      state: 2,
      stability: 0.5,
      stabilityFast: null,
      difficulty: 5,
      reps: 3,
      lastReviewed: Date.now() - 86_400_000,
      due: Date.now() - 1,
    });
    await db.cards.update(catchUpCard.id, { state: 0, reps: 0, lastReviewed: null, due: null });

    render(
      <LazyMotion features={domAnimation}>
        <ThemeProvider>
          <AccentProvider>
            <ToastProvider>
              <MemoryRouter initialEntries={[`/course/${course.id}/study`]}>
                <Routes>
                  <Route path="/course/:courseId/study" element={<CourseStudyFlow />} />
                </Routes>
              </MemoryRouter>
            </ToastProvider>
          </AccentProvider>
        </ThemeProvider>
      </LazyMotion>,
    );

    await waitFor(() =>
      expect(document.querySelector('[data-study-card-id]')).toHaveAttribute(
        'data-study-card-id',
        dueCard.id,
      ),
    );
    const progress = screen.getByRole('progressbar', { name: 'Session progress' });
    const statuses = () =>
      Array.from(progress.querySelectorAll('[data-session-card-status]'), (segment) =>
        segment.getAttribute('data-session-card-status'),
      );
    const entrance = document.querySelector('[data-study-entrance]');
    expect(entrance).not.toBeNull();

    await answerManually();

    // Contiguous quiet Card practice advances in place into Catch-up without remounting LearnMode.
    await waitFor(() =>
      expect(document.querySelector('[data-study-card-id]')).toHaveAttribute(
        'data-study-card-id',
        catchUpCard.id,
      ),
    );
    expect(document.querySelector('[data-study-entrance]')).toBe(entrance);
    expect(await db.reviewHistory.count()).toBe(1);

    expect(statuses()).toEqual(['correct', 'current']);
    expect(progress).toHaveAttribute('aria-valuetext', '1 of 2 reviews complete');

    // Undo stays available for the final answer of the previous Card practice step.
    const undoButton = screen.getByRole('button', { name: 'Undo last answer' });
    expect(undoButton).toBeEnabled();
    fireEvent.click(undoButton);

    await waitFor(() =>
      expect(document.querySelector('[data-study-card-id]')).toHaveAttribute(
        'data-study-card-id',
        dueCard.id,
      ),
    );
    await waitFor(async () => expect(await db.reviewHistory.count()).toBe(0));

    expect(statuses()).toEqual(['current']);

    // Let the planner settle before checking the result of the replacement answer.
    fireEvent.click(await screen.findByText(/^show answer$/i, { selector: 'button' }));
    fireEvent.click(await screen.findByRole('button', { name: 'No' }));
    await waitFor(() =>
      expect(document.querySelector('[data-study-card-id]')).toHaveAttribute(
        'data-study-card-id',
        catchUpCard.id,
      ),
    );
    expect(await db.reviewHistory.count()).toBe(1);
    expect(screen.getByRole('progressbar')).toBe(progress);
    expect(statuses()).toEqual(['wrong', 'current']);
    await answerManually();
    await waitFor(async () => expect(await db.reviewHistory.count()).toBe(2));
  });

  it('continues the same quiet practice block in memory without reloading the course and preserves Undo', async () => {
    const startLoadSpy = vi.spyOn(sessionLoadingModule, 'startSessionLoad');
    const courseSourceSpy = vi.spyOn(sessionPoolModule, 'loadCourseSessionSource');
    const hydrateSpy = vi.spyOn(reviewHistoryReadModule, 'hydrateCardsWithHistory');
    try {
      const course = await createCourse('Exam continuation', {
        learnFirst: false,
        examDate: Date.now() + 7 * 86_400_000,
      });
      const lesson = await createLesson(course.id, 'Weimar Germany');
      const now = Date.now();
      await db.lessonCompletions.add({
        lessonId: lesson.id,
        completedAt: now - 86_400_000,
        updatedAt: now - 86_400_000,
      });
      for (let i = 0; i < 25; i += 1) {
        const card = await createLessonCard(
          course.id,
          lesson.id,
          'front_back',
          `Exam Q ${i + 1}`,
          `A ${i + 1}`,
        );
        await db.cards.update(card.id, {
          state: 2,
          stability: 1,
          stabilityFast: null,
          difficulty: 5,
          reps: 2,
          lastReviewed: now - 86_400_000,
          due: now + 3 * 86_400_000,
        });
      }

      render(
        <LazyMotion features={domAnimation}>
          <ThemeProvider>
            <AccentProvider>
              <ToastProvider>
                <MemoryRouter initialEntries={[`/course/${course.id}/study`]}>
                  <Routes>
                    <Route path="/course/:courseId/study" element={<CourseStudyFlow />} />
                  </Routes>
                </MemoryRouter>
              </ToastProvider>
            </AccentProvider>
          </ThemeProvider>
        </LazyMotion>,
      );

      await waitFor(() => expect(document.querySelector('[data-study-card-id]')).toBeTruthy());

      const answerNext = async () => {
        const before = document
          .querySelector('[data-study-card-id]')
          ?.getAttribute('data-study-card-id');
        await answerManually();
        await waitFor(() => {
          const after = document
            .querySelector('[data-study-card-id]')
            ?.getAttribute('data-study-card-id');
          expect(after).toBeTruthy();
          expect(after).not.toBe(before);
        });
        return before!;
      };

      // Cross the first block boundary (assessment -> curricular) and second (curricular -> curricular).
      let card20Id = '';
      for (let i = 1; i <= 19; i += 1) await answerNext();
      const loadsBeforeCard20 = startLoadSpy.mock.calls.length;
      hydrateSpy.mockClear();
      card20Id = await answerNext();

      // Same-scope continuation runs synchronously in memory without startSessionLoad.
      expect(startLoadSpy.mock.calls.length).toBe(loadsBeforeCard20);
      // CourseStudyFlow's preloaded course source avoids any duplicate loadCourseSessionSource scan.
      expect(courseSourceSpy).not.toHaveBeenCalled();
      // Step-boundary refresh hydrates only the changed cards, not all 25 cards.
      expect(hydrateSpy.mock.calls.every((call) => call[0].length <= 10)).toBe(true);
      expect(await db.reviewHistory.count()).toBe(20);

      // Undo on card 21 still restores card 20 across the in-memory block boundary.
      fireEvent.click(screen.getByRole('button', { name: 'Undo last answer' }));
      await waitFor(() =>
        expect(document.querySelector('[data-study-card-id]')).toHaveAttribute(
          'data-study-card-id',
          card20Id,
        ),
      );
      await waitFor(async () => expect(await db.reviewHistory.count()).toBe(19));
    } finally {
      startLoadSpy.mockRestore();
      courseSourceSpy.mockRestore();
      hydrateSpy.mockRestore();
    }
  });

  it('admits a card that becomes due while answering the initial quiet due-review pool', async () => {
    const course = await createCourse('Newly due', { learnFirst: false });
    const lesson = await createLesson(course.id, 'Lesson 1');
    const now = Date.now();
    const first = await createLessonCard(course.id, lesson.id, 'front_back', 'Due now', 'A1');
    const second = await createLessonCard(course.id, lesson.id, 'front_back', 'Due later', 'A2');
    await db.cards.update(first.id, {
      state: 2,
      stability: 0.5,
      stabilityFast: null,
      difficulty: 5,
      reps: 3,
      lastReviewed: now - 86_400_000,
      due: now - 1000,
    });
    await db.cards.update(second.id, {
      state: 2,
      stability: 0.5,
      stabilityFast: null,
      difficulty: 5,
      reps: 3,
      lastReviewed: now - 86_400_000,
      due: now + 60_000,
    });

    render(
      <LazyMotion features={domAnimation}>
        <ThemeProvider>
          <AccentProvider>
            <ToastProvider>
              <MemoryRouter initialEntries={[`/course/${course.id}/study`]}>
                <Routes>
                  <Route path="/course/:courseId/study" element={<CourseStudyFlow />} />
                </Routes>
              </MemoryRouter>
            </ToastProvider>
          </AccentProvider>
        </ThemeProvider>
      </LazyMotion>,
    );

    await waitFor(() =>
      expect(document.querySelector('[data-study-card-id]')).toHaveAttribute(
        'data-study-card-id',
        first.id,
      ),
    );

    // Second card becomes due before the first card is answered.
    await db.cards.update(second.id, { due: Date.now() - 1000, updatedAt: Date.now() + 1 });

    await answerManually();

    await waitFor(() =>
      expect(document.querySelector('[data-study-card-id]')).toHaveAttribute(
        'data-study-card-id',
        second.id,
      ),
    );
  });
});
