import { expectAppDestination } from '../../../../tests/helpers/expectAppDestination';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseAnalytics } from './CourseAnalytics';
import { ToastProvider } from '../components/ui/Toast';
import { CourseSectionNavigation } from '../components/course/CourseSectionNavigation';
import { makeCard, makeCourse, makeExamDate, makeLesson } from '../course/path.testFixtures';
import type { Course } from '@lacuna/core/db/types';
import { MS_PER_DAY } from '@lacuna/core/fsrs/params';

const mocks = vi.hoisted(() => ({
  course: { id: 'course-1', name: 'Mathematics', archived: false } as Course,
  records: undefined as unknown,
}));

vi.mock('../state/useCourseData', () => ({
  useCourse: () => mocks.course,
  useCourseReviewHistory: () => [],
}));

vi.mock('../state/useCourseProgressRecords', () => ({
  useCourseProgressRecords: () => mocks.records,
}));

vi.mock('../components/course/CourseTabs', () => ({
  CourseTabs: () => <nav>Course tabs</nav>,
}));

vi.mock('../state/motionSpeed', () => ({
  useMotionSpeed: () => ['normal'],
  speedMultiplier: () => 1,
}));

function records(course: Course) {
  const now = Date.now();
  const card = (id: string, lessonId: string, reviewed: boolean) =>
    makeCard({
      id,
      deckId: course.id,
      courseId: course.id,
      primaryLessonId: lessonId,
      ...(reviewed
        ? {
            state: 2 as const,
            lastReviewed: now - MS_PER_DAY,
            stability: 20,
            stabilityFast: 2,
            difficulty: 5,
            due: now + 19 * MS_PER_DAY,
          }
        : {}),
    });
  return {
    course,
    lessons: [
      makeLesson({ id: 'a', courseId: course.id, name: 'Cells', orderIndex: 0 }),
      makeLesson({ id: 'b', courseId: course.id, name: 'Enzymes', orderIndex: 1 }),
    ],
    cards: [card('a1', 'a', true), card('a2', 'a', false), card('b1', 'b', true)],
    assessments: [
      makeExamDate({
        id: 'near',
        courseId: course.id,
        name: 'Topic test',
        examDate: now + 3 * MS_PER_DAY,
        lessonIds: ['a'],
      }),
      makeExamDate({
        id: 'final',
        courseId: course.id,
        name: 'Final paper',
        kind: 'final',
        examDate: now + 60 * MS_PER_DAY,
      }),
    ],
    links: [],
    exposures: [],
    concepts: [],
  };
}

describe('CourseAnalytics', () => {
  beforeEach(() => {
    mocks.course = makeCourse({
      id: 'course-1',
      name: 'Mathematics',
      examDate: Date.now() + 60 * MS_PER_DAY,
    });
    mocks.records = records(mocks.course);
  });

  it('offers recovery for a missing course before waiting for its history', () => {
    mocks.records = { ...records(mocks.course), course: null };
    render(
      <MemoryRouter initialEntries={['/course/missing/analytics']}>
        <Routes>
          <Route path="/course/:courseId/analytics" element={<CourseAnalytics />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'This course could not be found.' })).toBeVisible();
    expectAppDestination(screen.getByRole('link', { name: 'Back to Today' }), '/');
    expect(
      screen.queryByRole('status', { name: 'Loading course progress' }),
    ).not.toBeInTheDocument();
  });

  it('keeps the exam it is about in the address, and studies for it', () => {
    render(
      <MemoryRouter initialEntries={['/course/course-1/analytics?assessment=near']}>
        <ToastProvider>
          <Routes>
            <Route path="/course/:courseId/analytics" element={<CourseAnalytics />} />
            <Route path="/course/:courseId/study" element={<p>Study opened</p>} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText('Topic test')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Exams' }));
    expect(screen.queryByText('Topic test')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Weakest' }));
    expect(screen.queryByRole('button', { name: 'Study for this exam' })).not.toBeInTheDocument();
  });

  it('keeps archived analytics read-only without active-course navigation', () => {
    mocks.course = { ...mocks.course, archived: true };
    mocks.records = records(mocks.course);

    render(
      <MemoryRouter initialEntries={['/course/course-1/analytics']}>
        <ToastProvider>
          <Routes>
            <Route
              path="/course/:courseId/analytics"
              element={
                <>
                  <CourseSectionNavigation courseId="course-1" />
                  <CourseAnalytics />
                </>
              }
            />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );

    expectAppDestination(screen.getByRole('link', { name: 'Archived courses' }), '/archived');
    expect(screen.queryByText('Course tabs')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Study/ })).not.toBeInTheDocument();
  });
});

it('shows no empty chart until a card is learnt', () => {
  mocks.course = makeCourse({ id: 'course-1', name: 'Mathematics' });
  const { cards, ...rest } = records(mocks.course);
  mocks.records = { ...rest, cards: cards.filter((card) => card.state === 0) };
  render(
    <MemoryRouter initialEntries={['/course/course-1/analytics']}>
      <ToastProvider>
        <Routes>
          <Route path="/course/:courseId/analytics" element={<CourseAnalytics />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
  expect(screen.getByText('No cards learnt yet')).toBeVisible();
  expect(screen.queryByRole('radio', { name: 'Weakest' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Study' })).toBeEnabled();
});
