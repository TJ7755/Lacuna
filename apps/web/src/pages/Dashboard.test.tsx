import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type * as ReactRouterDom from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Today } from '../components/dashboard/useTodayRows';
import {
  chooseStudyTarget,
  chosenStudyTarget,
  markOnboardingPending,
  onboardingPending,
} from '../onboarding/onboardingState';
import { Dashboard } from './Dashboard';

const page = vi.hoisted(() => ({
  today: undefined as Today | undefined,
  destination: undefined as string | undefined,
}));
vi.mock('react-router-dom', async (load) => ({
  ...(await load<typeof ReactRouterDom>()),
  useNavigation: () => ({
    location: page.destination ? { pathname: page.destination } : undefined,
  }),
}));
vi.mock('../components/dashboard/useTodayRows', () => ({ useToday: () => page.today }));
vi.mock('../state/ShellCourseData', () => ({
  useSidebarData: () => (page.today ? { courses: [] } : undefined),
}));
vi.mock('./AddCourse', () => ({ AddCourse: () => <h1>Add course</h1> }));
vi.mock('../components/import/ImportSurface', () => ({ ImportSurface: () => <h1>Import</h1> }));

const row = (id: string, state: Today['rows'][number]['state']): Today['rows'][number] => ({
  id,
  name: id,
  state,
  due: state === 'study' ? 3 : 0,
  minutes: 1,
  bars: [],
  hasPendingUpdate: false,
});
function Place() {
  const { pathname } = useLocation();
  return <output>{pathname}</output>;
}
const element = (entry: string) => (
  <MemoryRouter initialEntries={[entry]}>
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="*" element={null} />
    </Routes>
    <Place />
  </MemoryRouter>
);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  page.today = undefined;
  page.destination = undefined;
});

describe('Home', () => {
  it('waits for the courses, then opens the first with something to study', () => {
    const view = render(element('/'));
    expect(screen.getByRole('status')).toHaveTextContent('/');
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    page.today = {
      rows: [row('finished', 'done'), row('due', 'study')],
      minutes: 1,
      studied: true,
    };
    view.rerender(element('/'));
    expect(document.querySelector('output')).toHaveTextContent('/course/due/study');
  });

  it('adds a course when there are none, or when asked', async () => {
    page.today = { rows: [], minutes: 0, studied: false };
    const view = render(element('/'));
    expect(await screen.findByRole('heading', { name: 'Add course' })).toBeInTheDocument();
    view.unmount();
    page.today = { rows: [row('due', 'study')], minutes: 1, studied: false };
    render(element('/?add=1'));
    expect(await screen.findByRole('heading', { name: 'Add course' })).toBeInTheDocument();
  });

  it('opens Import from its link', async () => {
    page.today = { rows: [row('due', 'study')], minutes: 1, studied: false };
    render(element('/?import=1'));
    expect(await screen.findByRole('heading', { name: 'Import' })).toBeInTheDocument();
  });

  it('ends a pending onboarding only on arrival', () => {
    markOnboardingPending();
    chooseStudyTarget({ mode: 'exam', examDate: 1_000 });
    page.destination = '/start';
    page.today = { rows: [], minutes: 0, studied: false };
    const leaving = render(element('/'));
    expect(onboardingPending()).toBe(true);
    expect(chosenStudyTarget()).toEqual({ mode: 'exam', examDate: 1_000 });
    leaving.unmount();
    page.destination = undefined;
    act(() => void render(element('/')));
    expect(onboardingPending()).toBe(false);
  });
});
