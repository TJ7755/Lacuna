import './progress.css';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePageShortcuts } from '../../hooks/usePageShortcuts';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { SegmentedPills } from '../ui/SegmentedPills';
import { planProgress, type PlanInput, type ProgressView } from './plan';
import { useBars } from './useBars';

type ChartInput = Omit<PlanInput, 'view' | 'w' | 'h'>;

/**
 * One bar per learnt card, a line that says what they show or what is pointed at, and the
 * questions they can be arranged to answer. Digits choose a question, arrows point along the
 * bars and Enter opens what is pointed at.
 */
export function ProgressChart({
  input,
  view,
  onView,
  views,
}: {
  input: ChartInput;
  view: ProgressView;
  onView: (view: ProgressView) => void;
  views: readonly { value: ProgressView; label: string }[];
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

  // Changing the size only moves the bars to where they belong; it is not a new answer.
  useEffect(() => {
    if (!plan) return;
    const jump = drawn.current !== undefined && drawn.current !== size;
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

  const move = useCallback(
    (event: KeyboardEvent) => {
      const { target, key } = event;
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (target !== document.body && target !== field.current) return;
      const spots = plan?.spots ?? [];
      if (key === 'Escape' && pick !== null) setPick(null);
      else if ((key === 'ArrowRight' || key === 'ArrowLeft') && spots.length) {
        const by = key === 'ArrowRight' ? 1 : -1;
        const from = pick ?? (by > 0 ? -1 : spots.length);
        setPick(Math.max(0, Math.min(spots.length - 1, from + by)));
      } else if ((key === 'Enter' || key === ' ') && at?.to) void navigate(at.to);
      else return;
      event.preventDefault();
    },
    [at, navigate, pick, plan],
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
        data-open={at?.to ? '' : undefined}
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
          const to = index === null ? undefined : plan?.spots[index]?.to;
          if (to && pointed.current === index) void navigate(to);
        }}
      >
        <canvas ref={canvas} aria-hidden="true" />
        {plan?.labels.map((label) => (
          <span
            key={`${view}${label.text}${label.x}${label.y}`}
            aria-hidden="true"
            data-strong={label.strong || undefined}
            style={{ left: label.x, top: label.y, width: label.w, textAlign: label.align }}
          >
            {label.text}
          </span>
        ))}
      </div>
      <div id="progress-say" className="progress-say" role="status">
        <p>{at?.name ?? plan?.name}</p>
        <small>{at?.detail ?? plan?.detail}</small>
      </div>
      <div className="progress-views">
        <SegmentedPills
          label="Arrange by"
          value={view}
          options={views}
          onChange={choose}
          stack={false}
        />
      </div>
    </>
  );
}
