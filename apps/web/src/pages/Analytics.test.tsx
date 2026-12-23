import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Card } from '@lacuna/core/db/types';
import { ToastProvider } from '../components/ui/Toast';
import { makeCard, makeCourse } from '../course/path.testFixtures';
import { Analytics } from './Analytics';

const live = vi.hoisted(() => ({ courses: [] as unknown[], cards: [] as Card[] }));

vi.mock('../state/useData', () => ({
  useAllCards: () => live.cards,
  useAllReviewHistory: () => [],
}));
vi.mock('../state/useCourseData', () => ({ useCourses: () => live.courses }));
vi.mock('../state/useProgressSources', async () => {
  const { useMemo } = await import('react');
  return {
    useProgressSources: (courses: { id: string }[], cards: Card[]) =>
      useMemo(
        () =>
          courses.map((course) => ({
            course,
            lessons: [],
            cards: cards.filter((card) => card.courseId === course.id),
            assessments: [],
            links: [],
            concepts: [],
          })),
        [courses, cards],
      ),
  };
});

const learnt = (id: string, courseId: string, lapses = 0) =>
  makeCard({
    id,
    deckId: courseId,
    courseId,
    lapses,
    state: 2,
    lastReviewed: Date.now() - 86_400_000,
    stability: 20,
    stabilityFast: 2,
    difficulty: 5,
    due: Date.now() + 86_400_000,
  });

const show = () =>
  render(
    <MemoryRouter>
      <ToastProvider>
        <Analytics />
      </ToastProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  live.courses = [
    makeCourse({ id: 'biology', name: 'Biology' }),
    makeCourse({ id: 'old', name: 'Old course', archived: true }),
  ];
  live.cards = [learnt('cell', 'biology'), learnt('gone', 'old', 9)];
});

it('is one chart with its questions and nothing beneath it', () => {
  show();
  expect(screen.getByRole('heading', { level: 1, name: 'All courses' })).toBeVisible();
  expect(screen.getByRole('group', { name: 'Cards' })).toBeInTheDocument();
  for (const name of ['Courses', 'Exams', 'Weakest', 'Coming up', 'Past month'])
    expect(screen.getByRole('radio', { name })).toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: 'Topics' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Details' })).not.toBeInTheDocument();
});

it('leads from the weakest cards to those often missed, counting active courses only', () => {
  const page = show();
  fireEvent.click(screen.getByRole('radio', { name: 'Weakest' }));
  expect(
    screen.queryByRole('button', { name: 'Often missed across all courses' }),
  ).not.toBeInTheDocument();
  page.unmount();
  live.cards = [...live.cards, learnt('missed', 'biology', 9)];
  show();
  expect(
    screen.queryByRole('button', { name: 'Often missed across all courses' }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('radio', { name: 'Weakest' }));
  expect(screen.getByRole('button', { name: 'Often missed across all courses' })).toBeEnabled();
});
