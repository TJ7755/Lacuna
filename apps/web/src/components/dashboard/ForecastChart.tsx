import { easeSeries, recallTicks, smoothPath, spreadLabels } from './forecastChartMaths';
import { scaledSpring } from '../ui/motion';
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { m as motion } from 'motion/react';
import { MOTION_EASING } from '../ui/motion';
import { formatDate, formatShortDate } from '../../utils/datetime';
import type { CourseForecast, ForecastPoint } from '@lacuna/core/fsrs/courseForecast';
import { STATUS_LABEL, type ForecastStatus } from './forecastStatus';
import { useCourseColours } from '../../state/ShellCourseData';

export interface ForecastLine {
  id: string;
  name: string;
  status: ForecastStatus;
  forecast: CourseForecast;
  /** The stop-now figure over the chart's past days, ending today at `forecast.ifStopped`. */
  history: ForecastPoint[];
}

const WIDE_WIDTH = 640;
const LEFT = 40;
const RIGHT = 16;
const TOP = 14;
const BOTTOM = 34;

/**
 * Drawing at the rendered width keeps labels legible as the panels resize.
 * The surface grows when the legend wraps.
 * The first measurement lands before paint, so the chart never shows at a guessed size
 * and then resizes, shifting everything below it.
 */
function useChartSize(compact: boolean) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ width: WIDE_WIDTH, height: 260 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (entries?: ResizeObserverEntry[]) => {
      const svgEntry = entries?.find((entry) => !entry.target || entry.target === el);
      const width = Math.round(
        el.getBoundingClientRect().width || svgEntry?.contentRect.width || WIDE_WIDTH,
      );
      // Legend rows grow the page instead of taking space away from the plot.
      const height = Math.round(
        compact ? 158 : Math.max(140, Math.min(260, window.innerHeight - 460, width * 0.5)),
      );
      setSize((current) =>
        current.width === width && current.height === height ? current : { width, height },
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    const onResize = () => measure();
    observer.observe(el);
    window.addEventListener('resize', onResize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [compact]);
  return { ref, W: size.width, H: size.height, narrow: size.width < 480 };
}

const DAY = 86_400_000;
/** Smallest vertical gap between today's percentage labels. */
const LABEL_GAP = 22;
/**
 * Beyond this many courses the chart spotlights the highest stop-now forecasts, descending,
 * and keeps the others available through their queue rows or the expanded legend.
 */
const SPOTLIGHT_LIMIT = 4;

/**
 * Exam-day forecast: how much of each course would be recalled on exam day if study
 * stopped now, traced over recent days up to today against the target. The window runs
 * `past` days back and `future` days ahead; nothing is projected after today, which only
 * holds the exam markers. Lines draw in, today's points land with a small spring, and
 * choosing a course in the legend brings its line forward. With many courses only the highest
 * stop-now forecasts are prominent and labelled; the rest appear when chosen.
 */
export function ForecastChart({
  lines: inputLines,
  compact = false,
  queueCourse,
  now,
  past,
  future,
  multiplier,
}: {
  lines: ForecastLine[];
  compact?: boolean;
  queueCourse?: string | null;
  now: number;
  past: number;
  future: number;
  multiplier: number;
}) {
  const colours = useCourseColours();
  const titleId = useId();
  const { ref, W, H, narrow } = useChartSize(compact);
  const [preview, setFocus] = useState<string | null>(null);
  const [prevQueueCourse, setPrevQueueCourse] = useState(queueCourse);
  if (queueCourse !== prevQueueCourse) {
    setPrevQueueCourse(queueCourse);
    // A new queue interaction supersedes a retained legend preview.
    if (queueCourse) setFocus(null);
  }
  const [selected, setSelected] = useState<string | null>(null);
  const allExam = inputLines.every((line) => line.forecast.hasExam);
  const noExam = inputLines.every((line) => !line.forecast.hasExam);
  const title = allExam ? 'Exam-day forecast' : noExam ? 'Four-week forecast' : 'Recall forecast';
  const [expanded, setExpanded] = useState(false);
  const lines = useMemo(() => {
    const availableLines = inputLines.filter(
      (line): line is typeof line & { forecast: typeof line.forecast & { ifStopped: number } } =>
        line.forecast.ifStopped !== null,
    );
    const ranked = [...availableLines]
      .sort((a, b) => b.forecast.ifStopped - a.forecast.ifStopped)
      .slice(0, SPOTLIGHT_LIMIT);
    const ids = new Set(ranked.map((line) => line.id));
    return [...ranked, ...availableLines.filter((line) => !ids.has(line.id))];
  }, [inputLines]);
  const spotlit = Math.min(SPOTLIGHT_LIMIT, lines.length);
  const focus = [preview, queueCourse, selected].find((id) => lines.some((line) => line.id === id));
  const hidden = lines.length - spotlit;
  const colour = (index: number) => colours.get(lines[index].id);
  const target = lines[0]?.forecast.target ?? 0.9;
  const sharedTarget = lines.every((line) => Math.abs(line.forecast.target - target) < 0.005);

  const direct = compact && !narrow && past > 0;
  const left = direct ? 6 : LEFT;
  const geometry = useMemo(() => {
    const start = now - past * DAY;
    const stop = now + future * DAY;
    const ticks = recallTicks([
      target,
      ...lines.flatMap((line) =>
        line.history.flatMap((point) => (point.recall === null ? [] : [point.recall])),
      ),
    ]);
    const top = ticks[0];
    const bottom = ticks[ticks.length - 1];
    // Reserve the end of the plot for the course names. Dates after today
    // still run along the axis below them.
    const todayX = W - 193;
    const x = (at: number) => {
      if (!direct) return left + ((at - start) / (stop - start)) * (W - left - RIGHT);
      return at <= now
        ? left + ((at - start) / (now - start)) * (todayX - left)
        : todayX + ((at - now) / (stop - now)) * (W - RIGHT - todayX);
    };
    const y = (recall: number) =>
      TOP + ((top - Math.max(bottom, Math.min(top, recall))) / (top - bottom)) * (H - TOP - BOTTOM);

    // Date labels: the window's start and today, then each exam inside the window,
    // dropping any that would collide.
    const marks: {
      at: number;
      label: string;
      strong: boolean;
      anchor: 'start' | 'middle' | 'end';
    }[] = [
      { at: start, label: formatShortDate(start), strong: false, anchor: 'start' },
      { at: now, label: 'Today', strong: true, anchor: 'middle' },
    ];
    const exams = [
      ...new Set(lines.filter((line) => line.forecast.hasExam).map((line) => line.forecast.end)),
    ].sort((a, b) => a - b);
    const inside = exams.filter((at) => at <= stop);
    // A phone has room for the word alone: the date would collide with Today. The label
    // centres on its marker unless half of it would run past the chart's edge.
    const halfLabel = narrow ? 18 : 44;
    for (const at of inside) {
      const tooClose = marks.some((mark) => Math.abs(x(mark.at) - x(at)) < (narrow ? 44 : 72));
      if (!tooClose)
        marks.push({
          at,
          label: narrow ? 'Exam' : `Exam ${formatShortDate(at)}`,
          strong: true,
          anchor: x(at) + halfLabel > W ? 'end' : 'middle',
        });
    }
    const beyond = exams.find((at) => at > stop);

    return { x, y, ticks, marks, inside, beyond };
  }, [lines, now, past, future, target, W, H, narrow, direct, left]);

  const { x, y, ticks, marks, inside, beyond } = geometry;
  useLayoutEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const placeLabels = () => {
      const labels = [...svg.querySelectorAll<SVGTextElement>('[data-date-priority]')].sort(
        (a, b) => Number(a.dataset.datePriority) - Number(b.dataset.datePriority),
      );
      const occupied: DOMRect[] = [];
      for (const label of labels) {
        const bounds = label.getBoundingClientRect();
        const overlaps = occupied.some(
          (other) => bounds.left < other.right + 8 && bounds.right + 8 > other.left,
        );
        label.style.visibility = overlaps ? 'hidden' : 'visible';
        if (!overlaps) occupied.push(bounds);
      }
    };
    placeLabels();
    document.fonts?.addEventListener('loadingdone', placeLabels);
    return () => document.fonts?.removeEventListener('loadingdone', placeLabels);
  }, [marks, beyond, W, H, ref]);

  const draw = multiplier > 0;
  const plotTop = y(ticks[0]);
  const plotBottom = y(ticks[ticks.length - 1]);

  // Only spotlit courses, and whichever course is chosen in the legend, carry today's
  // figure. The figures sit beside their points, nudged apart where courses agree and
  // kept off the axis.
  // Keep the legend still as its buttons gain focus. A queue preview can
  // instead show a course outside the default four.
  const isolated = direct && focus !== queueCourse ? null : focus;
  const isolatedIndex = isolated ? lines.findIndex((line) => line.id === isolated) : -1;
  const labelled = lines.filter((line, index) =>
    isolated ? line.id === isolated : index < spotlit,
  );
  const spread = spreadLabels(
    labelled.map((line) => y(line.forecast.ifStopped)),
    plotTop + LABEL_GAP / 2,
    plotBottom - LABEL_GAP / 2,
    LABEL_GAP,
  );
  const labelY = new Map(labelled.map((line, i) => [line.id, spread[i]]));

  const legendItem = (line: (typeof lines)[number], index: number) => (
    <li
      key={line.id}
      style={
        direct
          ? {
              position: 'absolute',
              top: labelY.get(line.id) ?? y(line.forecast.ifStopped),
              left: x(now) + 10,
              right: 49,
              transform: 'translateY(-50%)',
              color: colour(index),
              opacity: isolated
                ? isolated === line.id
                  ? 1
                  : 0
                : focus && focus !== line.id
                  ? 0.6
                  : 1,
              pointerEvents: isolated && isolated !== line.id ? 'none' : undefined,
            }
          : undefined
      }
    >
      <button
        type="button"
        aria-pressed={selected === line.id}
        onClick={() => setSelected((value) => (value === line.id ? null : line.id))}
        onPointerEnter={() => setFocus(line.id)}
        onPointerLeave={() => setFocus(null)}
        onFocus={() => setFocus(line.id)}
        onBlur={() => setFocus(null)}
        className={
          direct
            ? 'flex w-full items-center text-sm font-semibold hover:underline'
            : 'inline-flex min-h-8 items-center gap-1.5 rounded-full px-2 transition-colors hover:bg-ink/5'
        }
      >
        <span
          aria-hidden="true"
          className={direct ? 'hidden' : 'h-2.5 w-2.5 rounded-full'}
          style={{ background: colour(index) }}
        />
        <span className="max-w-36 truncate" title={line.name}>
          {line.name}
        </span>
        {STATUS_LABEL[line.status] && (
          <span
            className={
              direct ? 'sr-only' : line.status === 'behind' ? 'text-warning-fg' : 'text-ink-faint'
            }
          >
            {STATUS_LABEL[line.status]}
          </span>
        )}
      </button>
    </li>
  );

  return (
    <div className="relative flex flex-col gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div>
          <h2
            id={titleId}
            className={compact ? 'font-display text-xl' : 'font-display text-xl sm:text-2xl'}
          >
            {title}
          </h2>
          <p className="text-sm text-ink-soft">
            {!allExam && !noExam
              ? 'At exams or in four weeks if you stop now'
              : 'If you stop studying now'}
          </p>
        </div>
        {sharedTarget && (
          <p className="inline-flex items-center gap-2 self-start text-xs text-ink-soft pt-1">
            <span
              aria-hidden="true"
              className="w-[18px] border-t-[1.5px] border-dashed border-ink"
            />
            {!compact && 'Target recall '}
            <strong className="font-bold tabular-nums">{Math.round(target * 100)}%</strong>
            {compact && ' target'}
          </p>
        )}
      </div>
      <ul
        className={
          direct
            ? 'absolute inset-x-0 bottom-0 z-[1]'
            : '-mx-2 flex flex-wrap gap-x-1 text-xs text-ink-soft'
        }
        style={direct ? { height: H } : undefined}
        aria-label="Courses"
      >
        {lines.slice(0, spotlit).map((line, index) => legendItem(line, index))}
        {expanded && lines.slice(spotlit).map((line, index) => legendItem(line, spotlit + index))}
        {!compact && hidden > 0 && (
          <li>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => {
                if (expanded) setSelected(null);
                setExpanded((open) => !open);
              }}
              className="inline-flex min-h-8 items-center gap-2 rounded-full px-2 text-ink-faint transition-colors hover:bg-ink/5 hover:text-ink"
            >
              {expanded ? 'Fewer' : `${hidden} more`}
            </button>
          </li>
        )}
      </ul>
      {isolated && direct && isolatedIndex >= spotlit && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[1]"
          style={{ height: H }}
        >
          <span
            className="flex items-center text-sm font-semibold"
            style={{
              position: 'absolute',
              top: labelY.get(isolated),
              left: x(now) + 10,
              right: 49,
              transform: 'translateY(-50%)',
              color: colour(isolatedIndex),
            }}
          >
            <span className="max-w-36 truncate">{lines[isolatedIndex].name}</span>
          </span>
        </div>
      )}
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-labelledby={titleId}
        aria-describedby={`${titleId}-desc`}
      >
        <desc id={`${titleId}-desc`}>
          {lines
            .map(
              (line) =>
                `${line.name}: ${Math.round(line.forecast.ifStopped * 100)}% recalled ${
                  line.forecast.hasExam ? `on ${formatDate(line.forecast.end)}` : 'in four weeks'
                } if you stop now`,
            )
            .join('. ')}
        </desc>
        <g
          className="fill-ink-faint text-sm tabular-nums"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {!direct &&
            ticks.map((tick) => {
              const isTarget = sharedTarget && Math.abs(tick - target) < 0.005;
              return (
                <text
                  key={tick}
                  x={LEFT - 12}
                  y={y(tick)}
                  textAnchor="end"
                  dominantBaseline="central"
                  className={isTarget ? 'fill-ink font-bold' : undefined}
                >
                  {Math.round(tick * 100)}
                </text>
              );
            })}
          {marks.map((mark) => (
            <text
              key={mark.at}
              data-date-priority={mark.at === now ? 0 : mark.strong ? 3 : 2}
              x={x(mark.at)}
              y={H - 10}
              textAnchor={mark.anchor}
              className={mark.strong ? 'fill-ink' : undefined}
            >
              {mark.label}
            </text>
          ))}
          {beyond !== undefined && (
            <text
              data-date-priority={1}
              x={W - RIGHT}
              y={H - 10}
              textAnchor="end"
              className="fill-ink"
            >
              Exam {formatShortDate(beyond)} →
            </text>
          )}
        </g>
        <line
          x1={left}
          x2={direct ? x(now) : W - RIGHT}
          y1={plotBottom}
          y2={plotBottom}
          className="stroke-line"
        />
        {[now, ...inside].map((at) => (
          <line
            key={at}
            x1={x(at)}
            x2={x(at)}
            y1={direct && at > now ? plotBottom - 4 : plotTop}
            y2={plotBottom}
            className="stroke-line"
          />
        ))}
        {sharedTarget && (
          <line
            x1={left}
            x2={direct ? x(now) : W - RIGHT}
            y1={y(target)}
            y2={y(target)}
            className="stroke-ink"
            strokeWidth={1.2}
            strokeDasharray="3 5"
            strokeOpacity={0.7}
          />
        )}
        {lines.map((line, index) => {
          const context = index >= spotlit;
          const focused = focus === line.id;
          const visible = focus ? focused : !context;
          const stroke = colour(index);
          const eased = easeSeries(
            line.history.flatMap((point) => (point.recall === null ? [] : [point.recall])),
          );
          const points = line.history
            .filter((point) => point.recall !== null)
            .map((point, i) => ({ x: x(point.at), y: y(eased[i]) }));
          const last = points[points.length - 1];
          if (!last) return null;
          const delay = 0.15 + Math.min(index, spotlit) * 0.12;
          return (
            <g
              key={line.id}
              data-course-id={line.id}
              fill={stroke}
              style={{
                opacity: visible ? 1 : 0,
                transition: `opacity ${200 * multiplier}ms`,
              }}
            >
              <motion.path
                d={smoothPath(points)}
                fill="none"
                stroke={stroke}
                strokeWidth={focused ? 3.5 : 2.6}
                strokeLinecap="round"
                initial={draw ? { pathLength: 0 } : false}
                animate={{ pathLength: 1 }}
                transition={{
                  duration: 1.1 * multiplier,
                  delay: delay * multiplier,
                  ease: MOTION_EASING.emphasised,
                }}
              />
              {visible && (
                <>
                  <motion.circle
                    cx={last.x}
                    cy={last.y}
                    r={5}
                    fill={stroke}
                    initial={draw ? { scale: 0 } : false}
                    animate={{ scale: 1 }}
                    style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                    transition={
                      draw
                        ? {
                            ...scaledSpring(multiplier, 520, 14),
                            delay: (delay + 1) * multiplier,
                          }
                        : { duration: 0 }
                    }
                  />
                  {draw && !context && (
                    <motion.circle
                      cx={last.x}
                      cy={last.y}
                      r={5}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={2}
                      style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                      initial={{ scale: 1, opacity: 0 }}
                      animate={{ scale: [1, 3.2], opacity: [0.6, 0] }}
                      transition={{
                        duration: 0.9 * multiplier,
                        delay: (delay + 1.05) * multiplier,
                        ease: 'easeOut',
                      }}
                    />
                  )}
                  {/* Paint the whole halo first: per-glyph strokes can erase neighbouring fills. */}
                  <use
                    href={`#${titleId}-label-${index}`}
                    aria-hidden="true"
                    fill="none"
                    className="stroke-surface"
                    strokeWidth={6}
                  />
                  <text
                    id={`${titleId}-label-${index}`}
                    x={direct ? W : last.x + 12}
                    textAnchor={direct ? 'end' : 'start'}
                    y={labelY.get(line.id) ?? last.y}
                    dominantBaseline="central"
                    className="font-display text-base font-semibold tabular-nums"
                  >
                    {Math.round(line.forecast.ifStopped * 100)}%
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
