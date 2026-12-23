import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { useOptionalSidebarData, useCourseColours } from '../../state/ShellCourseData';
import type { CourseBar } from '../../state/courseBars';
import { useImmersive } from '../../state/immersive';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { CardStrip } from '../course/CardStrip';
import { CourseName } from '../course/CourseName';
import { CourseTabs } from '../course/CourseTabs';
import { AppLink } from '../ui/AppLink';
import { countOf } from '../../utils/plural';
import { useStudySheet } from './StudySheetContext';
import {
  StudyFrameContext,
  type StudyFrameControls,
  type StudyFrameView,
} from './studyFrameContext';
import './StudyFrame.css';

const NO_BARS: CourseBar[] = [];

function RestingTabs({ courseId }: { courseId: string }) {
  const { openStudySheet } = useStudySheet();
  return (
    <CourseTabs courseId={courseId} onStudyOptions={(anchor) => openStudySheet(courseId, anchor)} />
  );
}

/** The Study page: a course's name and cards, with the current question beneath them. */
export function StudyFrame({
  courseId,
  started,
  onStart,
  leaveLabel = 'Courses',
  children,
}: {
  courseId: string;
  started: boolean;
  onStart: () => void;
  leaveLabel?: string;
  children: ReactNode;
}) {
  const data = useOptionalSidebarData();
  const colours = useCourseColours();
  const [speed] = useMotionSpeed();
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const [view, show] = useState<StudyFrameView | null>(null);
  const [bareCount, setBareCount] = useState(0);
  const [predicted, setPredicted] = useState<ReadonlyMap<string, boolean>>(new Map());
  const setBare = useCallback(
    (bare: boolean) => setBareCount((count) => count + (bare ? 1 : -1)),
    [],
  );
  const predict = useCallback((cardId: string, correct: boolean | null) => {
    setPredicted((before) => {
      const next = new Map(before);
      if (correct === null) next.delete(cardId);
      else next.set(cardId, correct);
      return next;
    });
  }, []);
  useImmersive(started);

  const saved = data?.bars[courseId] ?? NO_BARS;
  // The saved result replaces its prediction as soon as it reaches the strip.
  useEffect(() => {
    setPredicted((before) => {
      const next = new Map(before);
      for (const bar of saved) if (bar.state === 'done') next.delete(bar.cardId);
      return next.size === before.size ? before : next;
    });
  }, [saved]);
  const bars = useMemo(() => {
    const source = view?.bars ?? saved;
    if (!predicted.size) return source;
    return source.map((bar) =>
      predicted.get(bar.cardId) ? { ...bar, recall: 1, state: 'done' as const } : bar,
    );
  }, [view, saved, predicted]);

  const controls = useMemo<StudyFrameControls>(
    () => ({ courseId, started, start: onStart, actions, leaveLabel, predict, show, setBare }),
    [courseId, started, onStart, actions, leaveLabel, predict, setBare],
  );
  const course = data?.courses.find((entry) => entry.id === courseId);
  const name = view?.title ?? course?.name;
  const due = bars.filter((bar) => bar.state === 'due').length;
  const strip = (
    <CardStrip
      live
      courseId={view?.bars ? `${courseId}:${view.title}` : courseId}
      bars={bars}
      hue={view?.hue ?? colours.get(courseId)}
    />
  );

  return (
    <StudyFrameContext.Provider value={controls}>
      <div
        className="study-page"
        data-started={started || undefined}
        data-bare={bareCount > 0 || undefined}
        style={{ '--study-motion': speedMultiplier(speed) } as CSSProperties}
      >
        <header className="study-page-head">
          {started || view ? <h1>{name ?? '\u00a0'}</h1> : <CourseName course={course} />}
          {started ? (
            <span ref={setActions} className="study-acts" />
          ) : (
            <RestingTabs courseId={courseId} />
          )}
        </header>
        {bars.length > 0 &&
          (started ? (
            <div className="study-chart">{strip}</div>
          ) : (
            <AppLink
              to={`/course/${courseId}/analytics`}
              className="study-chart"
              data-press="none"
              aria-label={`${due} of ${countOf(bars.length, 'card')} due. Open Progress`}
            >
              {strip}
            </AppLink>
          ))}
        <div className="study-body">{children}</div>
      </div>
    </StudyFrameContext.Provider>
  );
}
