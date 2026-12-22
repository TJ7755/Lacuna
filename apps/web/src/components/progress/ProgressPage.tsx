import '../course/coursePage.css';
import '../course/courseRows.css';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ReviewHistoryEntry } from '@lacuna/core/db/reviewHistory';
import { clampResponseTimeSec } from '@lacuna/core/fsrs/grading';
import { DEFAULT_REVIEW_SECONDS } from '@lacuna/core/fsrs/stats';
import {
  progressCards,
  progressExams,
  progressPast,
  type ProgressSource,
} from '../../course/progressCards';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { useCourseColours } from '../../state/ShellCourseData';
import { hasCloze, renderClozeFront } from '../../utils/cloze';
import { plainText } from '../../utils/plainText';
import { countOf } from '../../utils/plural';
import { CourseFoot } from '../course/CourseFoot';
import { Button } from '../ui/Button';
import { WEAK, weakest, type ProgressCourse, type ProgressView } from './plan';
import { ProgressChart } from './ProgressChart';

const NAME_LENGTH = 160;

/** A card's front as a name. A picture says nothing in words, so it is called one. */
function cardName(front: string): string {
  const shown = hasCloze(front)
    ? renderClozeFront(front).replace(/<span class="cloze-blank">.*?<\/span>/gs, '…')
    : front;
  const text = plainText(shown.replace(/<[^>]*>/g, ' '));
  return text ? text.slice(0, NAME_LENGTH) : 'Picture card';
}

/** An exam the page is about, which measures its own cards on its own date. */
interface ProgressScope {
  assessmentId: string;
  cardIds: ReadonlySet<string>;
  date?: number;
}

/** The chart, whatever `children` say in figures beneath it, and what to do next at the foot. */
export function ProgressPage({
  sources,
  history,
  now,
  single,
  scope,
  onWhole,
  children,
}: {
  sources: ProgressSource[];
  history: readonly ReviewHistoryEntry[];
  now: number;
  /** One course fills the chart; otherwise each is a row of it. */
  single: boolean;
  scope?: ProgressScope;
  /** Leaves the scope for the whole course. */
  onWhole?: () => void;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const colours = useCourseColours();
  const [chosen, setChosen] = useState<ProgressView>('groups');
  const [looksBack, setLooksBack] = useState(false);
  const setView = (next: ProgressView) => {
    setChosen(next);
    if (next === 'month') setLooksBack(true);
  };
  // One exam has nothing to compare, so that question goes while it is chosen.
  const view = scope && chosen === 'exams' ? 'groups' : chosen;

  const courses = useMemo<ProgressCourse[]>(
    () =>
      sources.map((source) => {
        const learnt = progressCards(source, now, scope?.date);
        return {
          id: source.course.id,
          name: source.course.name,
          hue: colours.get(source.course.id) ?? 'hsl(var(--series-1))',
          lessons: [...source.lessons].sort((a, b) => a.orderIndex - b.orderIndex),
          cards: learnt
            .filter((card) => !scope || scope.cardIds.has(card.id))
            .map((card) => ({ ...card, front: cardName(card.front) })),
          exams: progressExams(source, learnt, now),
        };
      }),
    [sources, now, scope, colours],
  );
  // Replaying four weeks of reviews takes a moment, so it waits until it is asked for, then stays.
  const past = useMemo(
    () =>
      looksBack
        ? progressPast(
            sources.map((source, index) => ({ source, learnt: courses[index].cards })),
            history,
            now,
          )
        : undefined,
    [looksBack, sources, courses, history, now],
  );
  const secondsPerCard = useMemo(
    () =>
      history.length
        ? history.reduce((sum, entry) => sum + clampResponseTimeSec(entry.responseTimeSec), 0) /
          history.length
        : DEFAULT_REVIEW_SECONDS,
    [history],
  );
  const input = useMemo(
    () => ({ courses, single, past, secondsPerCard, now }),
    [courses, single, past, secondsPerCard, now],
  );
  const views = [
    { value: 'groups' as const, label: single ? 'Lessons' : 'Courses' },
    ...(scope ? [] : [{ value: 'exams' as const, label: 'Exams' }]),
    { value: 'weakest' as const, label: 'Weakest' },
    { value: 'coming' as const, label: 'Coming up' },
    { value: 'month' as const, label: 'Past month' },
  ];

  const action = nextAction({ view, courses, sources, single, scope });
  const learnt = courses.some((course) => course.cards.length > 0);
  const { details, away, toggle } = useDetails(learnt);
  return (
    <>
      {learnt ? (
        <div className="progress-top" data-every={single ? undefined : ''}>
          <ProgressChart input={input} view={view} onView={setView} views={views} />
        </div>
      ) : (
        <p className="course-empty">No cards learnt yet</p>
      )}
      <div ref={details} className="progress-details" data-every={single ? undefined : ''}>
        {children}
      </div>
      <CourseFoot
        more={
          <>
            {scope && (
              <Button variant="ghost" onClick={onWhole}>
                Whole course
              </Button>
            )}
            {learnt && (
              <Button variant="ghost" onClick={toggle}>
                {away ? 'Chart' : 'Details'}
              </Button>
            )}
          </>
        }
      >
        {action && (
          <Button
            variant="primary"
            size="lg"
            className="w-full max-w-md"
            onClick={() => void navigate(action.to)}
          >
            <span className="truncate">{action.label}</span>
          </Button>
        )}
      </CourseFoot>
    </>
  );
}

/** The one thing this answer suggests doing. Archived courses are only looked at. */
function nextAction({
  view,
  courses,
  sources,
  single,
  scope,
}: {
  view: ProgressView;
  courses: ProgressCourse[];
  sources: ProgressSource[];
  single: boolean;
  scope?: ProgressScope;
}): { label: string; to: string } | undefined {
  const active = courses.filter((_, index) => !sources[index].course.archived);
  if (!active.length) return undefined;
  const dueIn = (course: ProgressCourse) => course.cards.filter((card) => card.due).length;
  const weak = weakest(active.flatMap((course) => course.cards)).slice(0, WEAK);

  if (!single) {
    const score = (course: ProgressCourse) =>
      view === 'weakest'
        ? weak.filter((card) => card.courseId === course.id).length
        : view === 'exams'
          ? -(course.exams[0]?.date ?? Number.MAX_VALUE)
          : dueIn(course);
    const course = active.reduce((best, next) => (score(next) > score(best) ? next : best));
    return { label: `Study ${course.name}`, to: `/course/${course.id}/study` };
  }

  const [course] = active;
  const study = `/course/${course.id}/study`;
  if (view === 'weakest') {
    const cards = weak.filter((card) => card.practise);
    if (cards.length)
      return {
        label: cards.length === 1 ? 'Study this card' : `Study these ${cards.length}`,
        to: `${study}?review=exam&cards=${cards.map((card) => encodeURIComponent(card.id)).join(',')}`,
      };
  }
  if (scope && scope.date !== undefined && scope.cardIds.size)
    return {
      label: 'Study for this exam',
      to: `${study}?assessmentId=${encodeURIComponent(scope.assessmentId)}`,
    };
  const due = dueIn(course);
  return due && !scope
    ? { label: `Study ${countOf(due, 'due card')}`, to: `${study}?review=due` }
    : { label: 'Study', to: study };
}

/** Goes down to the figures and back up to the chart. */
function useDetails(shown: boolean) {
  const [speed] = useMotionSpeed();
  const behavior = speedMultiplier(speed) === 0 ? ('auto' as const) : ('smooth' as const);
  const details = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const top = details.current?.previousElementSibling;
    if (!top || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setAway(entry.intersectionRatio < 0.5), {
      threshold: [0.5],
    });
    observer.observe(top);
    return () => observer.disconnect();
  }, [shown]);
  const toggle = () =>
    away
      ? details.current?.previousElementSibling?.scrollIntoView({ behavior, block: 'end' })
      : details.current?.scrollIntoView({ behavior, block: 'start' });
  return { details, away, toggle };
}
