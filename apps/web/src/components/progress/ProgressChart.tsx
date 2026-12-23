import './progress.css';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { usePageShortcuts } from '../../hooks/usePageShortcuts';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { SegmentedPills } from '../ui/SegmentedPills';
import type { PlanInput, ProgressView, Spot } from './chart';
import { addDays } from './days';
import { monthStep } from './examPlans';
import { planProgress } from './plan';
import { useBars } from './useBars';

type ChartInput = Omit<PlanInput, 'view' | 'w' | 'h'>;

export interface ChartHandle {
  /** Shows the months before or after these. */
  turn: (by: 1 | -1) => void;
}

const opens = (spot: Spot) => !!(spot.lesson || spot.day || spot.topic || spot.to);

/**
 * One bar per learnt card, a line that says what they show or what is pointed at, and the
 * questions they can be arranged to answer. Digits choose a question, arrows point along the
 * bars and Enter opens what is pointed at. In an exam, Space or Enter puts a lesson in or takes
 * it out, and on the calendar the arrows walk through the days.
 */
export function ProgressChart({
  input,
  view,
  onView,
  views,
  onLesson,
  onDay,
  onTopic,
  onMonths,
  onBack,
  ref,
}: {
  input: ChartInput;
  view: ProgressView;
  onView: (view: ProgressView) => void;
  views: readonly { value: ProgressView; label: string }[];
  onLesson: (id: string, upTo: boolean) => void;
  onDay: (day: string) => void;
  /** Shows the parts of a topic. */
  onTopic: (id: string) => void;
  /** Moves the calendar on by this many months. */
  onMonths: (by: number) => void;
  /** What Escape does when nothing is pointed at. */
  onBack?: () => void;
  ref?: Ref<ChartHandle>;
}) {
  const navigate = useNavigate();
  const [speed] = useMotionSpeed();
  const { canvas, show } = useBars(speedMultiplier(speed));
  const field = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number }>();
  const drawn = useRef<{ w: number; h: number }>(undefined);
  const [pick, setPick] = useState<number | null>(null);

  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    const measure = () => {
      const { width: w, height: h } = element.getBoundingClientRect();
      setSize((now) => (now && now.w === w && now.h === h ? now : { w, h }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const plan = useMemo(
    () => size && planProgress({ ...input, view, ...size }),
    [input, view, size],
  );
  const at = pick === null ? undefined : plan?.spots[pick];
  const step = monthStep(size?.w ?? 0);
  useImperativeHandle(
    ref,
    () => ({
      turn: (by) => {
        setPick(null);
        onMonths(by * step);
      },
    }),
    [onMonths, step],
  );

  // A new question starts with nothing pointed at, whoever asked it.
  const question = `${view} ${input.topics?.of?.id ?? ''}`;
  const asked = useRef(question);
  useLayoutEffect(() => {
    if (asked.current === question) return;
    asked.current = question;
    setPick(null);
  }, [question]);
  // Walking off the end of the calendar turns it, then lands on the day it was heading for.
  const heading = useRef<string>(undefined);
  useLayoutEffect(() => {
    if (!heading.current || !plan) return;
    const index = plan.spots.findIndex((spot) => spot.day === heading.current);
    heading.current = undefined;
    setPick(index < 0 ? null : index);
  }, [plan]);

  // Changing the size only moves the bars to where they belong; it is not a new answer.
  useEffect(() => {
    if (!plan) return;
    // A chart that grows for a longer list of lessons does so because it was asked a new one.
    const jump = drawn.current !== undefined && drawn.current !== size && !plan.tall;
    drawn.current = size;
    show(plan.marks, at?.keys, jump);
  }, [plan, at, size, show]);

  const choose = (next: ProgressView) => {
    setPick(null);
    onView(next);
  };
  usePageShortcuts(
    Object.fromEntries(views.map(({ value }, index) => [`${index + 1}`, () => choose(value)])),
  );

  const open = useCallback(
    (spot: Spot, upTo: boolean) => {
      if (spot.lesson) onLesson(spot.lesson, upTo);
      else if (spot.day) onDay(spot.day);
      else if (spot.topic) onTopic(spot.topic);
      else if (spot.to) void navigate(spot.to);
    },
    [navigate, onDay, onLesson, onTopic],
  );
  const move = useCallback(
    (event: KeyboardEvent) => {
      const { target, key } = event;
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (key === 'Escape') {
        if (document.querySelector('[role="dialog"][aria-modal="true"], [data-path-editor-host]'))
          return;
        if (pick !== null) setPick(null);
        else if (onBack) onBack();
        else return;
        event.preventDefault();
        return;
      }
      const on = target instanceof Element && target.closest('[data-lesson]');
      if (target !== document.body && target !== field.current && !on) return;
      const spots = plan?.spots ?? [];
      const arrow = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[key];
      if (arrow && spots.length) {
        if (view === 'date') {
          const { today, chosen } = input.dates ?? {};
          const start = spots.find((spot) => spot.day === chosen) ?? spots[0];
          const to = at?.day ? addDays(at.day, arrow) : start.day!;
          if (today && to < today) return;
          const index = spots.findIndex((spot) => spot.day === to);
          if (index >= 0) setPick(index);
          else {
            heading.current = to;
            onMonths(Math.sign(arrow) * step);
          }
        } else {
          const lessons = !!spots[0].lesson;
          const across = Math.abs(arrow) === 1;
          if (!across && !lessons) return;
          // Lessons in a grid run down each column; in a row they run along it.
          const column = lessons ? spots.filter((spot) => spot.x === spots[0].x).length : 1;
          const by = Math.sign(arrow) * (across && plan?.tall ? column : 1);
          const next = pick === null ? (by > 0 ? 0 : spots.length - 1) : pick + by;
          if (Math.abs(by) > 1 && (next < 0 || next >= spots.length)) return;
          setPick(Math.max(0, Math.min(spots.length - 1, next)));
        }
      } else if ((key === 'Enter' || key === ' ') && at && !on && opens(at))
        open(at, event.shiftKey);
      else return;
      event.preventDefault();
    },
    [at, input.dates, onBack, onMonths, open, pick, plan, step, view],
  );
  useEffect(() => {
    window.addEventListener('keydown', move);
    return () => window.removeEventListener('keydown', move);
  }, [move]);

  const spotAt = (event: { clientX: number; clientY: number }) => {
    const box = field.current?.getBoundingClientRect();
    if (!box || !plan) return null;
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const index = plan.spots.findIndex(
      (spot) => x >= spot.x && x < spot.x + spot.w && y >= spot.y && y < spot.y + spot.h,
    );
    return index < 0 ? null : index;
  };
  // A finger has no way to point first, so its first tap points and its second opens.
  const pointed = useRef<number | null>(null);

  return (
    <>
      <div
        ref={field}
        role="group"
        aria-label="Cards"
        aria-describedby="progress-say"
        tabIndex={0}
        className="progress-field"
        data-open={at && opens(at) ? '' : undefined}
        style={
          {
            minHeight: plan?.tall,
            '--hue': input.courses[0]?.hue,
          } as CSSProperties
        }
        onPointerDown={(event) => {
          pointed.current = event.pointerType === 'mouse' ? spotAt(event) : pick;
        }}
        onPointerMove={(event) => setPick(spotAt(event))}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setPick(null);
        }}
        onClick={(event) => {
          const index = spotAt(event);
          setPick(index);
          const spot = index === null ? undefined : plan?.spots[index];
          // Choosing can be taken back by choosing again, so only leaving the page asks twice.
          if (spot && (!spot.to || pointed.current === index)) open(spot, event.shiftKey);
        }}
      >
        <canvas ref={canvas} aria-hidden="true" />
        {view === 'date' && at && (
          <i
            aria-hidden="true"
            className="progress-ring"
            style={{ left: at.x, top: at.y, width: at.w - 3, height: at.h - 3 }}
          />
        )}
        {plan?.labels.map((label) => {
          const style = {
            left: label.x,
            top: label.y,
            width: label.w,
            textAlign: label.align,
          };
          const { lesson } = label;
          if (lesson)
            return (
              <button
                key={lesson}
                type="button"
                data-press="none"
                data-lesson=""
                data-pointed={at?.lesson === lesson || undefined}
                aria-pressed={label.on}
                style={{ left: label.x, top: label.y, maxWidth: label.w }}
                onFocus={(event) => {
                  if (event.currentTarget.matches(':focus-visible'))
                    setPick(plan.spots.findIndex((spot) => spot.lesson === lesson));
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  onLesson(lesson, event.shiftKey);
                }}
              >
                {label.text}
              </button>
            );
          return (
            <span
              key={`${view}${label.text}${label.x}${label.y}`}
              aria-hidden="true"
              data-strong={label.strong || undefined}
              data-tint={label.tint}
              style={style}
            >
              {label.text}
            </span>
          );
        })}
      </div>
      <div id="progress-say" className="progress-say" role="status">
        <p>{at?.name ?? plan?.name}</p>
        <small>{at?.detail ?? plan?.detail}</small>
      </div>
      {views.length > 0 && (
        <div className="progress-views">
          <SegmentedPills
            label="Arrange by"
            value={view}
            options={views}
            onChange={choose}
            stack={false}
          />
        </div>
      )}
    </>
  );
}
