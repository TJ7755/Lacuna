import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForecastChart } from './ForecastChart';
import type { CourseForecast } from '@lacuna/core/fsrs/courseForecast';

import { courseColours } from '../../course/colour';

let courseIds: string[];
vi.mock('../../state/ShellCourseData', () => ({
  useCourseColours: () => courseColours(courseIds),
}));
beforeEach(() => {
  courseIds = ['a', 'b', 'c'];
});

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 9, 8);

function forecast(days: number): CourseForecast {
  return { end: NOW + days * DAY, hasExam: true, target: 0.9, ifStopped: 0.62 };
}

function renderChart(days: number) {
  const history = [0, 1, 2].map((k) => ({ at: NOW - (2 - k) * 9 * DAY, recall: 0.4 + k * 0.11 }));
  return render(
    <ForecastChart
      lines={[{ id: 'c', name: 'Course', status: 'behind', forecast: forecast(days), history }]}
      now={NOW}
      past={18}
      future={12}
      multiplier={0}
    />,
  );
}

describe('ForecastChart axis', () => {
  it('places today 60% across the plot and labels its stop-now figure once', () => {
    const { container } = renderChart(7);
    const width = Number(container.querySelector('svg')!.getAttribute('viewBox')!.split(' ')[2]);
    const dot = container.querySelector('circle')!;
    // The plot runs from 40px in to 16px short of the right edge.
    expect(Number(dot.getAttribute('cx'))).toBeCloseTo(40 + 0.6 * (width - 56));
    expect(screen.getAllByText('62%')).toHaveLength(1);
    expect(screen.getByText(/^Exam \d{1,2} [A-Za-z]{3}$/)).toBeInTheDocument();
  });

  it('centres the exam label on its marker at phone width', () => {
    // A 322px plot, as on a 390px phone, where the exam sits within 48px of the right edge.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private callback: ResizeObserverCallback) {}
        observe() {
          this.callback([{ contentRect: { width: 322 } } as ResizeObserverEntry], this as never);
        }
        disconnect() {}
      },
    );
    try {
      renderChart(7);
      expect(screen.getByText('Exam')).toHaveAttribute('text-anchor', 'middle');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('points to an exam beyond the window from the axis edge', () => {
    renderChart(40);
    expect(screen.queryByText(/^Exam \d{1,2} [A-Za-z]{3}$/)).not.toBeInTheDocument();
    expect(screen.getByText(/^Exam .+ →$/)).toBeInTheDocument();
  });

  it('colours each course apart and states its status in the legend', () => {
    const history = [0, 1, 2].map((k) => ({ at: NOW - (2 - k) * 9 * DAY, recall: 0.7 + k * 0.1 }));
    const ahead = { ...forecast(7), ifStopped: 0.95 };
    const { container } = render(
      <ForecastChart
        lines={[
          { id: 'a', name: 'Biology', status: 'ahead', forecast: ahead, history },
          { id: 'b', name: 'Chemistry', status: 'ahead', forecast: ahead, history },
          { id: 'c', name: 'Physics', status: 'behind', forecast: forecast(7), history },
        ]}
        now={NOW}
        past={18}
        future={12}
        multiplier={0}
      />,
    );
    const strokes = [...container.querySelectorAll('path')].map((path) =>
      path.getAttribute('stroke'),
    );
    expect(new Set(strokes).size).toBe(3);
    expect(screen.getByRole('button', { name: 'Biology On track' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Physics Behind' })).toBeInTheDocument();
  });

  it('spotlights the highest forecasts in stable descending order and keeps the rest quiet until asked', () => {
    const history = [0, 1, 2].map((k) => ({ at: NOW - (2 - k) * 9 * DAY, recall: 0.1 * k }));
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
    courseIds = names;
    const recalls = [0.01, 0.02, 0.03, 0.04, 0.05, 0.8, 0.8, 0.9, 0.8];
    const { container } = render(
      <ForecastChart
        lines={names.map((name, i) => ({
          id: name,
          name,
          status: 'behind' as const,
          forecast: { ...forecast(7), ifStopped: recalls[i] },
          history: history.map((point) => ({ ...point, recall: recalls[i] })),
        }))}
        now={NOW}
        past={18}
        future={12}
        multiplier={0}
      />,
    );
    // Only the spotlit courses carry today's figure; identity colours survive ranking.
    const labels = [...container.querySelectorAll('text.font-display')];
    expect(labels.map((label) => label.textContent)).toEqual(['90%', '80%', '80%', '80%']);
    const colours = [
      'hsl(var(--series-1))',
      'hsl(var(--series-5))',
      'hsl(var(--accent-ink))',
      'hsl(var(--series-2))',
    ];
    labels.forEach((label, index) => {
      expect(label.closest('g')).toHaveAttribute('fill', colours[index]);
      expect(label.closest('g')!.querySelector('path')).toHaveAttribute('stroke', colours[index]);
    });
    const legend = screen.getByRole('list', { name: 'Courses' });
    const courseNames = () =>
      [...legend.querySelectorAll('span[title]')].map((name) => name.textContent);
    expect(courseNames()).toEqual(['H', 'F', 'G', 'I']);
    const strokes = [...container.querySelectorAll('path')].map((path) =>
      path.getAttribute('stroke'),
    );
    expect(new Set(strokes).size).toBe(6);
    expect(container.querySelector('g[data-course-id="A"]')).toHaveStyle({ opacity: '0' });
    expect(screen.queryByRole('button', { name: 'D Behind' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '5 more' }));
    expect(courseNames()).toEqual(['H', 'F', 'G', 'I', 'A', 'B', 'C', 'D', 'E']);
    const d = screen.getByRole('button', { name: 'D Behind' });
    fireEvent.focus(d);
    expect(container.querySelector('g[data-course-id="D"] path')).toHaveAttribute(
      'stroke',
      'hsl(var(--series-3))',
    );
    expect(container.querySelectorAll('text.font-display')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Fewer' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('lets a new queue preview supersede a retained legend focus without unmounting legend buttons', () => {
    const history = [0, 1, 2].map((k) => ({ at: NOW - (2 - k) * 9 * DAY, recall: 0.5 + k * 0.1 }));
    const names = ['A', 'B', 'C', 'D', 'E'];
    courseIds = names;
    const recalls = [0.95, 0.85, 0.75, 0.65, 0.45];
    const lines = names.map((name, i) => ({
      id: name,
      name,
      status: 'behind' as const,
      forecast: { ...forecast(7), ifStopped: recalls[i] },
      history: history.map((point) => ({ ...point, recall: recalls[i] })),
    }));
    const { container, rerender } = render(
      <ForecastChart
        lines={lines}
        compact
        queueCourse={null}
        now={NOW}
        past={18}
        future={12}
        multiplier={0}
      />,
    );

    const legendA = screen.getByRole('button', { name: 'A Behind' });
    act(() => legendA.focus());
    expect(container.querySelector('g[data-course-id="A"]')).toHaveStyle({ opacity: '1' });
    expect(container.querySelector('g[data-course-id="B"]')).toHaveStyle({ opacity: '0' });

    // A new queue hover supersedes the retained keyboard focus on A.
    rerender(
      <ForecastChart
        lines={lines}
        compact
        queueCourse="B"
        now={NOW}
        past={18}
        future={12}
        multiplier={0}
      />,
    );
    expect(container.querySelector('g[data-course-id="B"]')).toHaveStyle({ opacity: '1' });
    expect(container.querySelector('g[data-course-id="A"]')).toHaveStyle({ opacity: '0' });
    expect(legendA).toBeInTheDocument();

    // A newer legend interaction still supersedes a retained queue focus.
    const legendC = screen.getByRole('button', { name: 'C Behind' });
    fireEvent.pointerEnter(legendC);
    expect(container.querySelector('g[data-course-id="C"]')).toHaveStyle({ opacity: '1' });
    expect(container.querySelector('g[data-course-id="B"]')).toHaveStyle({ opacity: '0' });

    // Previewing a fifth course outside the spotlight keeps the legend buttons mounted.
    rerender(
      <ForecastChart
        lines={lines}
        compact
        queueCourse="E"
        now={NOW}
        past={18}
        future={12}
        multiplier={0}
      />,
    );
    expect(container.querySelector('g[data-course-id="E"]')).toHaveStyle({ opacity: '1' });
    expect(screen.getByText('E')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'A Behind' })).toBe(legendA);

    // Clearing queue focus as keyboard focus enters the legend leaves the destination mounted.
    rerender(
      <ForecastChart
        lines={lines}
        compact
        queueCourse={null}
        now={NOW}
        past={18}
        future={12}
        multiplier={0}
      />,
    );
    act(() => legendA.focus());
    expect(document.activeElement).toBe(legendA);
    expect(container.querySelector('g[data-course-id="A"]')).toHaveStyle({ opacity: '1' });
  });
});
