import { expectAppDestination } from '../../../../tests/helpers/expectAppDestination';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/ui/Toast';
import { Analytics } from './Analytics';
import { writeAdvancedDetails } from '../state/advancedDetails';

const live = vi.hoisted(() => ({
  history: [] as {
    timestamp: number;
    deckId: string;
    courseId: string;
    averagePredictedRetrievability: number;
  }[],
  courses: [] as { id: string; name: string; archived?: boolean }[],
  cards: [] as Record<string, unknown>[],
}));

vi.mock('../state/useData', () => ({
  useAllCards: () => live.cards,
  useDashboardForecastHistories: () => undefined,
  useAllReviewHistory: () => [],
  useAllSessionHistory: () => live.history,
}));

vi.mock('../state/useCourseData', () => ({
  useCourses: () => live.courses,
  useCourseDashboardData: () => undefined,
}));

vi.mock('../state/useProgressSources', () => {
  const none: never[] = [];
  return { useProgressSources: () => none };
});

vi.mock('../components/analytics/useChartColours', () => ({
  useChartColours: () => ({
    accent: '#000',
    ink: '#000',
    inkFaint: '#000',
    line: '#000',
    positive: '#000',
    surface: '#fff',
  }),
}));

vi.mock('../components/analytics/ChartCard', () => ({
  ChartFrame: () => null,
  ChartCard: ({
    title,
    description,
    emptyMessage,
    data,
    empty,
    action,
  }: {
    title: string;
    description?: string;
    emptyMessage?: string;
    data?: { rows: unknown[] };
    empty?: boolean;
    action?: React.ReactNode;
  }) => (
    <section aria-label={title} data-rows={data?.rows.length}>
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {emptyMessage && <p>{emptyMessage}</p>}
      {!empty && action}
    </section>
  ),
}));

vi.mock('../components/analytics/CourseComparison', () => ({
  CourseComparison: () => <section>Course comparison</section>,
}));

vi.mock('recharts', () => ({
  Area: () => null,
  AreaChart: ({ children }: { children?: React.ReactNode }) => children,
  Bar: ({ children }: { children?: React.ReactNode }) => children,
  BarChart: ({ children }: { children?: React.ReactNode }) => children,
  CartesianGrid: () => null,
  Cell: () => null,
  Line: () => null,
  LineChart: ({ children }: { children?: React.ReactNode }) => children,
  ResponsiveContainer: ({ children }: { children?: React.ReactNode }) => children,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));

const Page = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>
    <ToastProvider>{children}</ToastProvider>
  </MemoryRouter>
);

describe('Analytics', () => {
  beforeEach(() => localStorage.removeItem('lacuna.advancedDetails'));

  it('keeps study evidence while hiding scheduler diagnostics with advanced details off', () => {
    localStorage.setItem('lacuna.advancedDetails', 'false');
    render(<Analytics />, { wrapper: Page });

    expect(screen.queryByRole('region', { name: 'Stability profile' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Prediction accuracy' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Summary' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Observed recall by card age' })).toBeInTheDocument();

    act(() => writeAdvancedDetails(true));
    expect(screen.getByRole('region', { name: 'Stability profile' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Prediction accuracy' })).toBeInTheDocument();
  });

  it('limits the exam-day score trajectory to the selected period', () => {
    const DAY = 86_400_000;
    live.courses = [{ id: 'c', name: 'Course' }];
    live.history = Array.from({ length: 60 }, (_, index) => ({
      timestamp: Date.now() - index * DAY,
      deckId: 'd',
      courseId: 'c',
      averagePredictedRetrievability: 0.8,
    }));
    try {
      render(<Analytics />, { wrapper: Page });
      const chart = screen.getByRole('region', { name: 'Predicted exam-day recall' });
      expect(chart).toHaveAttribute('data-rows', '30');
      fireEvent.click(screen.getByRole('button', { name: '7 days' }));
      expect(chart).toHaveAttribute('data-rows', '7');
    } finally {
      live.courses = [];
      live.history = [];
    }
  });

  it('shows a single day of predictions', () => {
    live.courses = [{ id: 'c', name: 'Course' }];
    live.history = [
      { timestamp: Date.now(), deckId: 'd', courseId: 'c', averagePredictedRetrievability: 0.73 },
    ];
    try {
      render(<Analytics />, { wrapper: Page });
      const chart = screen.getByRole('region', { name: 'Predicted exam-day recall' });
      expect(chart).toHaveTextContent(
        /Predicted 73% on .+\. Study on another day to see a trend\./,
      );
      expect(chart).toHaveAttribute('data-rows', '1');
    } finally {
      live.courses = [];
      live.history = [];
    }
  });

  it('leads with the headline figures and a period switch that defaults to 30 days', () => {
    render(<Analytics />, { wrapper: Page });

    const summary = screen.getByRole('region', { name: 'Summary' });
    for (const label of ['Reviews', 'Study time', 'Recall', 'Cards']) {
      expect(summary).toHaveTextContent(label);
    }
    expect(screen.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('gridcell')).toHaveLength(30);
    fireEvent.click(screen.getByRole('button', { name: '7 days' }));
    expect(screen.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '30 days' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getAllByRole('gridcell')).toHaveLength(7);
    expect(screen.getByText('0 reviews in 7 days')).toBeInTheDocument();
  });

  it('shows stability and leech counts and links to the affected cards', () => {
    live.courses = [{ id: 'c', name: 'Biology' }];
    live.cards = [
      { id: 'leech', courseId: 'c', lapses: 8, stability: 2, history: [] },
      { id: 'steady', courseId: 'c', lapses: 0, stability: 40, history: [] },
    ];
    try {
      render(<Analytics />, { wrapper: Page });
      const stability = screen.getByRole('region', { name: 'Stability profile' });
      expect(stability).toHaveTextContent('Days until recall falls to 90%');
      const leeches = screen.getByRole('region', { name: 'Leech count by course' });
      expect(leeches).toHaveAttribute('data-rows', '1');
      expectAppDestination(
        within(leeches).getByRole('link', { name: 'Show leech cards' }),
        '/search?filter=leech',
      );
    } finally {
      live.courses = [];
      live.cards = [];
    }
  });
});
