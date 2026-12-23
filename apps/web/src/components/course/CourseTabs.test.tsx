import { expectAppDestination } from '../../../../../tests/helpers/expectAppDestination';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RoutePrefetchContext } from '../../routes/RoutePrefetchContext';
import { CourseTabs } from './CourseTabs';

const prefetchRoute = vi.fn();

function renderAt(path: string) {
  return render(
    <RoutePrefetchContext value={prefetchRoute}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/course/:courseId" element={<CourseTabs courseId="course-1" />} />
          <Route path="/course/:courseId/cards" element={<CourseTabs courseId="course-1" />} />
          <Route path="/course/:courseId/questions" element={<CourseTabs courseId="course-1" />} />
          <Route path="/course/:courseId/analytics" element={<CourseTabs courseId="course-1" />} />
          <Route path="/course/:courseId/settings" element={<CourseTabs courseId="course-1" />} />
        </Routes>
      </MemoryRouter>
    </RoutePrefetchContext>,
  );
}

describe('CourseTabs', () => {
  it('slides to another section with arrow keys', () => {
    renderAt('/course/course-1');
    fireEvent.keyDown(screen.getByRole('link', { name: 'Lessons' }), { key: 'ArrowRight' });
    expect(screen.getByRole('link', { name: 'Questions' })).toHaveAttribute('aria-current', 'page');
  });

  beforeEach(() => prefetchRoute.mockClear());

  it('marks Lessons active on the course root route', () => {
    renderAt('/course/course-1');
    const active = screen.getByRole('link', { name: 'Lessons' });
    expect(active).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Cards' })).not.toHaveAttribute('aria-current');
  });

  it('marks Cards active on the cards route (and not Lessons)', () => {
    renderAt('/course/course-1/cards');
    expect(screen.getByRole('link', { name: 'Cards' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Lessons' })).not.toHaveAttribute('aria-current');
  });

  it('marks Questions active on the questions route', () => {
    renderAt('/course/course-1/questions');
    expect(screen.getByRole('link', { name: 'Questions' })).toHaveAttribute('aria-current', 'page');
  });

  it('marks Progress active on the course analytics route, between Cards and Settings', () => {
    renderAt('/course/course-1/analytics');
    const progress = screen.getByRole('link', { name: 'Progress' });
    expect(progress).toHaveAttribute('aria-current', 'page');
    expectAppDestination(progress, '/course/course-1/analytics');
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('aria-label'))).toEqual([
      'Study',
      'Lessons',
      'Questions',
      'Cards',
      'Progress',
      'Settings',
    ]);
  });

  it('marks Settings active on the settings route', () => {
    renderAt('/course/course-1/settings');
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
  });

  it('points each tab link at the right course-scoped route', () => {
    renderAt('/course/course-1');
    expectAppDestination(screen.getByRole('link', { name: 'Lessons' }), '/course/course-1');
    expectAppDestination(screen.getByRole('link', { name: 'Cards' }), '/course/course-1/cards');
    expectAppDestination(
      screen.getByRole('link', { name: 'Questions' }),
      '/course/course-1/questions',
    );
    expectAppDestination(
      screen.getByRole('link', { name: 'Settings' }),
      '/course/course-1/settings',
    );
  });

  it('opens the other ways to study only when Study is already open', () => {
    const onStudyOptions = vi.fn();
    render(
      <MemoryRouter initialEntries={['/course/course-1']}>
        <CourseTabs courseId="course-1" onStudyOptions={onStudyOptions} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Study' }));
    expect(onStudyOptions).not.toHaveBeenCalled();
    const study = screen.getByRole('link', { name: 'Study' });
    fireEvent.click(study);
    expect(onStudyOptions).toHaveBeenCalledWith(study);
  });

  it('prefetches a section on pointer hover, focus and pointerdown intent', () => {
    renderAt('/course/course-1');
    const cards = screen.getByRole('link', { name: 'Cards' });

    fireEvent.pointerEnter(cards);
    fireEvent.focus(cards);
    fireEvent.pointerDown(cards);

    expect(prefetchRoute).toHaveBeenNthCalledWith(1, '/course/course-1/cards');
    expect(prefetchRoute).toHaveBeenNthCalledWith(2, '/course/course-1/cards');
    expect(prefetchRoute).toHaveBeenNthCalledWith(3, '/course/course-1/cards');
  });
});
