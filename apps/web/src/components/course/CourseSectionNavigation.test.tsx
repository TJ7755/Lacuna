import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { CourseSectionNavigation } from './CourseSectionNavigation';

const state = vi.hoisted(() => ({ course: undefined as object | null | undefined }));
vi.mock('../../state/useCourseData', () => ({ useCourse: () => state.course }));
vi.mock('../../routes/useIdleRoutePrefetch', () => ({ useIdleRoutePrefetch: () => {} }));

const show = (pathname: string) =>
  render(
    <MemoryRouter initialEntries={[pathname]}>
      <CourseSectionNavigation courseId="c1" pathname={pathname} />
    </MemoryRouter>,
  );

beforeEach(() => {
  state.course = { id: 'c1', name: 'Biology' };
});

it('heads a course’s pages with its name', () => {
  show('/course/c1/cards');
  expect(screen.getByRole('heading', { level: 1, name: 'Biology' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Cards' })).toBeInTheDocument();
});

it('leaves a lesson’s page to be headed by the lesson', () => {
  show('/course/c1/lesson/l1');
  expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Biology' })).toBeInTheDocument();
});

it('leads an archived course back to the archive, with nothing to rename', () => {
  state.course = { id: 'c1', name: 'Biology', archived: true };
  show('/course/c1');
  expect(screen.getByRole('link', { name: 'Archived courses' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Cards' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('shows nothing for a course that is gone', () => {
  state.course = null;
  expect(show('/course/c1').container).toBeEmptyDOMElement();
});
