import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { ForecastSection } from './ForecastSection';

const DAY = 86_400_000;
const shell = vi.hoisted(() => ({ data: undefined as unknown, histories: undefined as unknown }));
vi.mock('../../state/useCourseData', () => ({ useCourseDashboardData: () => shell.data }));
vi.mock('../../state/useData', () => ({ useDashboardForecastHistories: () => shell.histories }));
vi.mock('../../state/ShellCourseData', () => ({ useCourseColours: () => new Map() }));
vi.mock('../../state/motionSpeed', () => ({
  useMotionSpeed: () => ['off'],
  speedMultiplier: () => 0,
}));

function setCourses(recalls: Record<string, number | undefined>, reviews: number[] = []) {
  const each = Object.entries(recalls);
  const drawn = each.filter(([, recall]) => recall !== undefined) as [string, number][];
  shell.data = {
    courses: each.map(([id]) => ({ id, name: id, examDate: Date.now() + 7 * DAY })),
    summaries: Object.fromEntries(each.map(([id]) => [id, { eligible: 3, cardCount: 10 }])),
    forecasts: Object.fromEntries(
      drawn.map(([id, ifStopped]) => [
        id,
        { end: Date.now() + 7 * DAY, hasExam: true, target: 0.9, ifStopped },
      ]),
    ),
    reviewActivity: new Map([['card', reviews]]),
    stats: { streak: 5 },
  };
  shell.histories = Object.fromEntries(
    drawn.map(([id, recall]) => [
      id,
      [
        { at: Date.now() - DAY, recall: recall / 2 },
        { at: Date.now(), recall },
      ],
    ]),
  );
}
beforeEach(() => {
  shell.data = undefined;
  shell.histories = undefined;
});

it('draws each course once, with its figure and where it stands', async () => {
  setCourses({ Biology: 0.93, History: 0.71 });
  render(<ForecastSection />);
  expect(await screen.findByRole('img', { name: 'Exam-day forecast' })).toBeInTheDocument();
  const legend = screen.getByRole('list', { name: 'Courses' });
  expect(within(legend).getByRole('button', { name: 'Biology On track' })).toBeInTheDocument();
  expect(within(legend).getByRole('button', { name: 'History Behind' })).toBeInTheDocument();
  expect(screen.getAllByText('93%')).toHaveLength(1);
  expect(screen.getAllByText('71%')).toHaveLength(1);
});

it('takes no room with nothing to forecast and nothing studied', () => {
  setCourses({ Biology: undefined });
  const { container } = render(<ForecastSection />);
  expect(container).toBeEmptyDOMElement();
});

it('counts reviews over seven days apart from the days studied this week', async () => {
  setCourses({ Biology: 0.9 }, [Date.now(), Date.now() - 1000]);
  render(<ForecastSection />);
  const figure = async (label: string) => (await screen.findByText(label)).parentElement;
  expect(await figure('days in a row')).toHaveTextContent('5');
  expect(await figure('reviews in the last 7 days')).toHaveTextContent('2');
  expect(screen.getByLabelText(/^Studied on \d of \d days this week/)).toBeInTheDocument();
});

it('holds its place while the history loads', () => {
  setCourses({ Biology: 0.9 });
  shell.histories = undefined;
  render(<ForecastSection />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading forecast');
});
