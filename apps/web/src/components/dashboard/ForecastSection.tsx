import './forecast.css';
import { useMemo } from 'react';
import { urgencyOrder } from '../../state/dashboardForecasts';
import { forecastWindow, useForecastRange } from '../../state/forecastRange';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { useCourseDashboardData } from '../../state/useCourseData';
import { useDashboardForecastHistories } from '../../state/useData';
import { weekSummary } from '../../state/weekSummary';
import { Button } from '../ui/Button';
import type { ForecastLine } from './ForecastChart';
import { forecastStatus } from './forecastStatus';
import { useForecastChart } from './useForecastChart';
import { WeekPanel } from './WeekPanel';

/** Every course's recall, back over the chosen window and on to its exam. */
export function ForecastSection() {
  const data = useCourseDashboardData();
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const { courses, forecasts, summaries, reviewActivity, stats } = data ?? {};

  const rows = useMemo(
    () =>
      urgencyOrder(
        (courses ?? [])
          .filter((course) => !course.archived)
          .map((course) => {
            const forecast = forecasts?.[course.id];
            return {
              id: course.id,
              name: course.name,
              examDate: course.examDate,
              due: summaries?.[course.id]?.eligible ?? 0,
              status: forecast ? forecastStatus(forecast) : ('steady' as const),
            };
          }),
        Date.now(),
      ),
    [courses, forecasts, summaries],
  );
  const week = useMemo(
    () =>
      reviewActivity ? weekSummary([...reviewActivity.values()].flat(), Date.now()) : undefined,
    [reviewActivity],
  );

  // The chart traces each forecast back over the chosen window, which needs graded
  // review history; navigation's shared data carries only review timestamps.
  const [forecastRange] = useForecastRange();
  const chartWindow = forecastWindow(forecastRange);
  const histories = useDashboardForecastHistories(data, chartWindow.past);
  const lines = useMemo<ForecastLine[]>(
    () =>
      rows.flatMap((row) => {
        const forecast = forecasts?.[row.id];
        const history = histories?.[row.id];
        return forecast && history
          ? [{ id: row.id, name: row.name, status: row.status, forecast, history }]
          : [];
      }),
    [rows, forecasts, histories],
  );
  const anyForecast = rows.some(
    (row) => forecasts?.[row.id] && (summaries?.[row.id]?.cardCount ?? 0) > 0,
  );
  const { Chart, failed, retry, reloadRequired } = useForecastChart(anyForecast);
  if (!anyForecast && (week?.reviewed ?? 0) === 0) return null;

  const nothingToPlot = histories !== undefined && lines.length === 0;
  return (
    <section
      aria-label="Forecast and this week"
      className="today-forecast flex flex-col gap-5 rounded-3xl bg-surface p-5 card-surface md:p-6"
    >
      <div className="today-forecast-chart">
        {Chart && lines.length > 0 ? (
          <Chart
            lines={lines}
            now={Date.now()}
            past={chartWindow.past}
            future={chartWindow.future}
            multiplier={m}
          />
        ) : (
          <div className="flex h-full flex-col items-start justify-center gap-3">
            <p
              role={failed ? 'alert' : 'status'}
              className={`text-sm text-ink-soft ${!failed && !nothingToPlot ? 'opacity-0' : ''}`}
            >
              {failed
                ? 'Could not load forecast.'
                : nothingToPlot
                  ? 'No cards to forecast.'
                  : 'Loading forecast…'}
            </p>
            {failed && (
              <Button size="sm" onClick={retry}>
                {reloadRequired ? 'Reload' : 'Retry'}
              </Button>
            )}
          </div>
        )}
      </div>
      {week && stats && <WeekPanel week={week} streak={stats.streak} multiplier={m} />}
    </section>
  );
}
