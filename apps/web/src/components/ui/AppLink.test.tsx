import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppLink, AppNavLink } from './AppLink';
import { RoutePrefetchContext } from '../../routes/RoutePrefetchContext';

function Location() {
  const location = useLocation();
  return (
    <output>
      {location.pathname}
      {location.search}
      {location.hash}
    </output>
  );
}

describe('app navigation', () => {
  it('navigates on Enter without exposing a native hover destination', () => {
    render(
      <MemoryRouter>
        <AppLink to="/share?course=1">Share</AppLink>
        <Location />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: 'Share' });
    expect(link).toHaveAttribute('data-href', '/share?course=1');
    expect(link).not.toHaveAttribute('href');
    link.focus();
    fireEvent.keyDown(link, { key: 'Enter' });
    expect(screen.getByRole('status')).toHaveTextContent('/share?course=1');
  });

  it('preserves active matching, including route boundaries', () => {
    render(
      <MemoryRouter initialEntries={['/course/one/cards']}>
        <AppNavLink to="/course/one">Course</AppNavLink>
        <AppNavLink to="/course/one" end>
          Exact
        </AppNavLink>
        <AppNavLink to="/course/on">Other</AppNavLink>
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Course' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Exact' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Other' })).not.toHaveAttribute('aria-current');
  });

  it('respects cancelled navigation and retains ordinary external and download links', () => {
    render(
      <MemoryRouter>
        <AppLink to="/share" onClick={(event) => event.preventDefault()}>
          Share
        </AppLink>
        <AppLink to="https://example.com">Website</AppLink>
        <AppLink to="/backup" download>
          Download
        </AppLink>
        <Location />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Share' }));
    expect(screen.getByRole('status')).toHaveTextContent('/');
    expect(screen.getByRole('link', { name: 'Website' })).toHaveAttribute(
      'data-href',
      'https://example.com',
    );
    expect(screen.getByRole('link', { name: 'Download' })).toHaveAttribute('data-href', '/backup');
  });
});

it('warms resolved internal destinations on pointer, focus and press without overriding cancelled intent', () => {
  const prefetchRoute = vi.fn();
  const entered = vi.fn();
  render(
    <MemoryRouter initialEntries={['/course/biology/cards']}>
      <RoutePrefetchContext value={prefetchRoute}>
        <Routes>
          <Route
            path="/course/:courseId/cards"
            element={
              <>
                <AppLink to="../questions" relative="path" onPointerEnter={entered}>
                  Questions
                </AppLink>
                <AppLink to="/settings" onFocus={(event) => event.preventDefault()}>
                  Cancelled
                </AppLink>
                <AppLink to="https://example.com">External</AppLink>
                <AppLink to="/backup" download>
                  Backup
                </AppLink>
              </>
            }
          />
        </Routes>
      </RoutePrefetchContext>
    </MemoryRouter>,
  );
  const questions = screen.getByRole('link', { name: 'Questions' });
  fireEvent.pointerEnter(questions);
  fireEvent.focus(questions);
  fireEvent.pointerDown(questions, { button: 0 });
  expect(entered).toHaveBeenCalledOnce();
  expect(vi.mocked(prefetchRoute).mock.calls).toEqual([
    ['/course/biology/questions'],
    ['/course/biology/questions'],
    ['/course/biology/questions'],
  ]);
  fireEvent.focus(screen.getByRole('link', { name: 'Cancelled' }));
  fireEvent.pointerEnter(screen.getByRole('link', { name: 'External' }));
  fireEvent.focus(screen.getByRole('link', { name: 'Backup' }));
  expect(prefetchRoute).toHaveBeenCalledTimes(3);
});
