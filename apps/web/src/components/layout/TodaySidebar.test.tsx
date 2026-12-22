import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { domAnimation, LazyMotion } from 'motion/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { ForecastChart } from '../dashboard/ForecastChart';
import type { Today } from '../dashboard/useTodayRows';
import { ToastProvider } from '../ui/Toast';
import { courseColours } from '../../course/colour';
import { TodaySidebar } from './TodaySidebar';

const ids = ['biology', 'history', 'physics'];
const row = (id: string, due: number): Today['rows'][number] => ({
  id,
  name: id[0].toUpperCase() + id.slice(1),
  state: due ? 'study' : 'done',
  due,
  minutes: due / 2,
  bars: [{ cardId: `${id}-1`, cardIds: [`${id}-1`], recall: 0.8, state: 'due' }] as never,
  hasPendingUpdate: false,
});
const today = vi.hoisted(() => ({ current: undefined as Today | undefined }));
const updateCourse = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock('../dashboard/useTodayRows', () => ({ useToday: () => today.current }));
vi.mock('../dashboard/SyncStatus', () => ({ SyncStatus: () => null }));
vi.mock('../../db/courseRepository', () => ({ updateCourse }));
vi.mock('../../state/motionSpeed', () => ({
  useMotionSpeed: () => ['off'],
  speedMultiplier: () => 0,
}));
vi.mock('../../state/ShellCourseData', () => ({
  useCourseColours: () => courseColours(ids),
  useSidebarData: () => ({ courses: ids.map((id) => ({ id, name: row(id, 0).name })) }),
}));

function Location() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}
function show(path: string, onSearch = vi.fn()) {
  render(
    <LazyMotion features={domAnimation}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <TodaySidebar onSearch={onSearch} />
        </ToastProvider>
        <Location />
      </MemoryRouter>
    </LazyMotion>,
  );
  return onSearch;
}
const press = (key: string) => act(async () => void fireEvent.keyDown(document.body, { key }));
const place = () => document.querySelector('output')!.textContent;

beforeEach(() => {
  localStorage.clear();
  today.current = {
    rows: [row('physics', 6), row('biology', 2), row('history', 0)],
    minutes: 4,
    studied: false,
  };
});

it('lists today’s courses in the order given, with the time and cards due', () => {
  show('/course/biology/study');
  expect(screen.getByRole('link', { name: 'Progress in every course' })).toHaveTextContent('4 min');
  const courses = within(screen.getByRole('list')).getAllByRole('link');
  expect(courses.map((link) => link.getAttribute('aria-label'))).toEqual([
    'Physics, 6 due',
    'Biology, 2 due',
    'History',
  ]);
  expect(courses[1]).toHaveAttribute('aria-current', 'page');
});

it('moves between courses and their sections from the keyboard', async () => {
  show('/course/physics/study');
  await press('j');
  expect(place()).toBe('/course/biology/study');
  await press('p');
  expect(place()).toBe('/course/biology/analytics');
  await press('j');
  expect(place()).toBe('/course/history/analytics');
  await press('k');
  await press('l');
  expect(place()).toBe('/course/biology');
  await press('+');
  expect(place()).toBe('/?add=1');
});

it('leaves a key that studying uses to studying', async () => {
  localStorage.setItem('lacuna-shortcut-bindings', JSON.stringify({ yes: 'j' }));
  show('/course/physics/study');
  await press('j');
  expect(place()).toBe('/course/physics/study');
});

it('offers an update in place of nothing else', () => {
  today.current!.rows[1].hasPendingUpdate = true;
  show('/course/physics/study');
  expect(screen.getByRole('link', { name: 'Update Biology' })).toHaveAttribute(
    'data-href',
    '/course/biology/updates',
  );
});

it('archives a course from its menu and can undo it', async () => {
  show('/course/physics/study');
  fireEvent.contextMenu(screen.getByRole('link', { name: 'Biology, 2 due' }), {
    clientX: 5,
    clientY: 5,
  });
  fireEvent.click(await screen.findByRole('menuitem', { name: /archive/i }));
  fireEvent.click(await screen.findByRole('button', { name: /^archive/i }));
  await waitFor(() => expect(updateCourse).toHaveBeenCalledWith('biology', { archived: true }));
  await waitFor(() =>
    expect(screen.getByRole('link', { name: 'Progress in every course' })).toHaveFocus(),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(updateCourse).toHaveBeenCalledWith('biology', { archived: false }));
});

it.each(['ContextMenu', 'F10'])('opens the menu with %s and hands focus back', async (key) => {
  show('/course/physics/study');
  const link = screen.getByRole('link', { name: 'Biology, 2 due' });
  act(() => link.focus());
  fireEvent.keyDown(link, { key, shiftKey: key === 'F10' });
  const item = await screen.findByRole('menuitem', { name: 'Archive' });
  expect(item).toHaveFocus();
  fireEvent.keyDown(item, { key: 'Escape' });
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  expect(link).toHaveFocus();
});

it('says so when archiving fails, and changes nothing', async () => {
  updateCourse.mockRejectedValueOnce(new Error('database unavailable'));
  show('/course/physics/study');
  fireEvent.contextMenu(screen.getByRole('link', { name: 'Biology, 2 due' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Archive' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Archive course' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was changed.');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});

it('draws a course in the same colour as the forecast', () => {
  show('/course/physics/study');
  const now = Date.UTC(2026, 9, 20);
  render(
    <LazyMotion features={domAnimation}>
      <ForecastChart
        now={now}
        past={18}
        future={12}
        multiplier={0}
        lines={ids.map((id) => ({
          id,
          name: row(id, 0).name,
          status: 'steady',
          forecast: { end: now + 28 * 86_400_000, hasExam: false, target: 0.9, ifStopped: 0.8 },
          history: [
            { at: now - 86_400_000, recall: 0.7 },
            { at: now, recall: 0.8 },
          ],
        }))}
      />
    </LazyMotion>,
  );
  const legend = screen.getByRole('list', { name: 'Courses' });
  const colours = ['Physics', 'Biology', 'History'].map((name) => {
    const link = screen.getByRole('link', { name: new RegExp(`^${name}`) });
    const strip = link.closest('li')!.querySelector<HTMLElement>('.card-strip')!;
    const swatch = within(legend)
      .getByRole('button', { name })
      .querySelector<HTMLElement>('span[aria-hidden]')!;
    expect(swatch.style.background).toBe(strip.style.getPropertyValue('--strip-hue'));
    return swatch.style.background;
  });
  expect(new Set(colours).size).toBe(3);
});
