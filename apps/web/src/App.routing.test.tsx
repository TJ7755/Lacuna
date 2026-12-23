import { act, render, screen } from '@testing-library/react';
import { Outlet, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./components/layout/RouteTransition', () => ({ RouteTransition: Outlet }));
vi.mock('./components/layout/AppShell', () => ({
  AppShell: () => (
    <div data-testid="study-shell">
      <Outlet />
    </div>
  ),
}));
vi.mock('./pages/Dashboard', () => ({ Dashboard: () => <h1>Dashboard</h1> }));
vi.mock('./pages/NotFound', () => ({ NotFound: () => <h1>Not found</h1> }));
vi.mock('./pages/TeacherHome', () => ({ TeacherHome: () => <h1>Gaps</h1> }));

import { router } from './App';

describe('application routes', () => {
  it('opens the teacher entry point outside the study shell', async () => {
    render(<RouterProvider router={router} />);
    await act(async () => {
      await router.navigate('/teach');
    });
    expect(await screen.findByRole('heading', { name: 'Gaps' })).toBeInTheDocument();
    expect(screen.queryByTestId('study-shell')).not.toBeInTheDocument();
  });
  it('redirects a Deck bookmark to the dashboard', async () => {
    render(<RouterProvider router={router} />);

    await act(async () => {
      await router.navigate('/deck/anything');
    });

    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Not found' })).not.toBeInTheDocument();
  });

  it('opens the public download route outside the application shell', async () => {
    render(<RouterProvider router={router} />);

    await act(async () => {
      await router.navigate('/download');
    });

    expect(
      await screen.findByRole('heading', { name: 'Lacuna for your computer' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Not found' })).not.toBeInTheDocument();
  });

  it('opens the not-found page outside the application shell for unknown routes', async () => {
    render(<RouterProvider router={router} />);

    await act(async () => {
      await router.navigate('/definitely-not-a-route');
    });

    expect(await screen.findByRole('heading', { name: 'Not found' })).toBeInTheDocument();
    expect(screen.queryByTestId('study-shell')).not.toBeInTheDocument();
  });
});
