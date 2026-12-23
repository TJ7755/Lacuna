import '../course/coursePage.css';
import '../course/courseRows.css';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { courseLessonOrderPreference } from '@lacuna/core/course/lessonOrder';
import type { ReviewHistoryEntry } from '@lacuna/core/db/reviewHistory';
import type { CourseAssessment } from '@lacuna/core/db/types';
import { isUpcomingExamDate } from '@lacuna/core/fsrs/examDate';
import { clampResponseTimeSec } from '@lacuna/core/fsrs/grading';
import { DEFAULT_REVIEW_SECONDS } from '@lacuna/core/fsrs/stats';
import {
  progressCards,
  progressExams,
  progressPast,
  type ProgressCard,
  type ProgressSource,
} from '../../course/progressCards';
import { usePageShortcuts } from '../../hooks/usePageShortcuts';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { useCourseColours } from '../../state/ShellCourseData';
import { hasCloze, renderClozeFront } from '../../utils/cloze';
import { plainText } from '../../utils/plainText';
import { countOf } from '../../utils/plural';
import { AssessmentPathEditor } from '../course/AssessmentPathEditor';
import { CourseFoot } from '../course/CourseFoot';
import { Button } from '../ui/Button';
import { EditableName } from '../ui/EditableName';
import type { ProgressCourse, ProgressView } from './chart';
import { dayOf, monthsBetween } from './days';
import { WEAK, weakest } from './plan';
import { ProgressChart, type ChartHandle } from './ProgressChart';
import { useExamPlanning } from './useExamPlanning';

const NAME_LENGTH = 160;
const NONE: ProgressCard[] = [];

/** A card's front as a name. A picture says nothing in words, so it is called one. */
function cardName(front: string): string {
  const shown = hasCloze(front)
    ? renderClozeFront(front).replace(/<span class="cloze-blank">.*?<\/span>/gs, '…')
    : front;
  const text = plainText(shown.replace(/<[^>]*>/g, ' '));
  return text ? text.slice(0, NAME_LENGTH) : 'Picture card';
}

/** The chart, whatever `children` say in figures beneath it, and what to do next at the foot. */
export function ProgressPage({
  sources,
  history,
  now,
  single,
  assessmentId,
  onScope,
  children,
}: {
  sources: ProgressSource[];
  history: readonly ReviewHistoryEntry[];
  now: number;
  /** One course fills the chart; otherwise each is a row of it. */
  single: boolean;
  /** The exam the page is about, which measures its own cards on its own date. */
  assessmentId?: string;
  /** Changes that exam, or leaves it for the whole course. */
  onScope?: (assessmentId: string | undefined) => void;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const colours = useCourseColours();
  const [chosen, setChosen] = useState<ProgressView>('groups');
  const [looksBack, setLooksBack] = useState(false);
  const [adding, setAdding] = useState(false);
  const [naming, setNaming] = useState<string>();
  const [editing, setEditing] = useState<CourseAssessment>();
  const [months, setMonths] = useState(0);
  const chart = useRef<ChartHandle>(null);

  const examDate = sources[0]?.assessments.find((row) => row.id === assessmentId)?.examDate;
  const learntIn = useMemo(
    () =>
      sources.map((source) =>
        progressCards(source, now, examDate).map((card) => ({
          ...card,
          front: cardName(card.front),
        })),
      ),
    [sources, now, examDate],
  );
  const planning = useExamPlanning(
    single ? sources[0] : undefined,
    assessmentId,
    learntIn[0] ?? NONE,
    now,
  );
  const { exam } = planning;
  const examCards = planning.plan?.cards;

  const setView = (next: ProgressView) => {
    setChosen(next);
    if (next !== 'date') setAdding(false);
    else if (!adding)
      setMonths(
        exam?.examDate === undefined
          ? 0
          : Math.max(0, monthsBetween(planning.dates!.today, dayOf(exam.examDate, exam.timeZone))),
      );
    if (next === 'month') setLooksBack(true);
  };
  const toExams = () => {
    onScope?.(undefined);
    setView('exams');
  };
  // One exam has nothing to compare, so that question goes while it is chosen.
  const view =
    (exam && chosen === 'exams') || (chosen === 'date' && !adding && !planning.canDate)
      ? 'groups'
      : chosen;

  const courses = useMemo<ProgressCourse[]>(
    () =>
      sources.map((source, index) => {
        const learnt = learntIn[index];
        return {
          id: source.course.id,
          name: source.course.name,
          hue: colours.get(source.course.id) ?? 'hsl(var(--series-1))',
          lessons: single
            ? planning.lessonOrder
            : [...source.lessons].sort((a, b) => a.orderIndex - b.orderIndex),
          cards: learnt.filter((card) => !examCards || examCards.has(card.id)),
          exams: progressExams(source, learnt, now),
        };
      }),
    [sources, learntIn, now, examCards, colours, single, planning.lessonOrder],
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
  const { plan, dates } = planning;
  const input = useMemo(
    () => ({
      courses,
      single,
      past,
      secondsPerCard,
      now,
      exam: plan,
      dates: dates && { ...dates, from: months },
    }),
    [courses, single, past, secondsPerCard, now, plan, dates, months],
  );

  const learnt = courses.some((course) => course.cards.length > 0);
  // An exam can be set up before any of its cards are learnt.
  const charted = learnt || adding || planning.canDate;
  // While a new exam waits for its day there is only that to answer.
  const views = [
    { value: 'groups' as const, label: single ? 'Lessons' : 'Courses' },
    ...(learnt
      ? [
          ...(exam ? [] : [{ value: 'exams' as const, label: 'Exams' }]),
          { value: 'weakest' as const, label: 'Weakest' },
          { value: 'coming' as const, label: 'Coming up' },
          { value: 'month' as const, label: 'Past month' },
        ]
      : []),
    ...(planning.canDate ? [{ value: 'date' as const, label: 'Date' }] : []),
  ];

  const startAdding = () => {
    setMonths(0);
    setAdding(true);
    setChosen('date');
  };
  const stopAdding = () => setView('exams');
  const { add, chooseDay } = planning;
  const saving = useRef(false);
  const onDay = async (day: string) => {
    if (!adding) return chooseDay(day);
    if (saving.current) return;
    saving.current = true;
    const made = await add(day);
    saving.current = false;
    if (!made) return;
    if (!made.named) setNaming(made.id);
    setAdding(false);
    setChosen('groups');
    onScope?.(made.id);
  };
  const onMonths = useCallback((by: number) => setMonths((at) => Math.max(0, at + by)), []);
  const canStart = planning.canAdd && !exam && !adding && (view === 'exams' || !learnt);
  usePageShortcuts({
    n: canStart ? startAdding : undefined,
    d: planning.canDate && !adding ? () => setView('date') : undefined,
    e: planning.canDate && exam ? () => setEditing(exam) : undefined,
  });

  const action = adding
    ? undefined
    : nextAction({ view, courses, sources, single, exam, cards: examCards });
  const { details, away, toggle } = useDetails(charted);
  const [source] = sources;
  return (
    <>
      {charted ? (
        <div
          className="progress-top"
          data-every={single ? undefined : ''}
          data-bare={action ? undefined : ''}
        >
          {exam && (
            <EditableName
              key={exam.id}
              as="p"
              className="progress-exam"
              name={exam.name}
              label="Exam name"
              onRename={planning.editable ? planning.rename : undefined}
              startSignal={naming === exam.id ? 1 : 0}
            />
          )}
          <ProgressChart
            ref={chart}
            input={input}
            view={view}
            onView={setView}
            views={adding ? [] : views}
            onLesson={planning.chooseLesson}
            onDay={(day) => void onDay(day)}
            onMonths={onMonths}
            onBack={
              adding ? stopAdding : view === 'date' ? () => setView('groups') : exam && toExams
            }
          />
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
            {exam && !adding && (
              <Button variant="ghost" onClick={toExams}>
                Exams
              </Button>
            )}
            {adding && (
              <Button variant="ghost" onClick={stopAdding}>
                Cancel
              </Button>
            )}
            {canStart && (
              <Button variant="ghost" onClick={startAdding}>
                {source.assessments.some((row) => isUpcomingExamDate(row.examDate, now))
                  ? 'New exam'
                  : 'Add exam date'}
              </Button>
            )}
            {view === 'date' ? (
              <>
                <Button variant="ghost" disabled={!months} onClick={() => chart.current?.turn(-1)}>
                  Earlier
                </Button>
                <Button variant="ghost" onClick={() => chart.current?.turn(1)}>
                  Later
                </Button>
              </>
            ) : (
              <>
                {exam && planning.canDate && (
                  <Button variant="ghost" onClick={() => setEditing(exam)}>
                    Edit
                  </Button>
                )}
                {charted && (
                  <Button variant="ghost" onClick={toggle}>
                    {away ? 'Chart' : 'Details'}
                  </Button>
                )}
              </>
            )}
          </>
        }
      >
        {action && (
          <Button
            variant="primary"
            size="lg"
            className="foot-main"
            onClick={() => void navigate(action.to)}
          >
            <span className="truncate">{action.label}</span>
          </Button>
        )}
      </CourseFoot>
      <AnimatePresence>
        {editing && (
          <AssessmentPathEditor
            key={editing.id}
            courseId={source.course.id}
            assessment={editing}
            schedulingOnly={!planning.editable}
            learnerOwnedOnly={planning.learnerOwned}
            lessons={source.lessons}
            cards={source.cards}
            links={source.links}
            preferredLessonIds={courseLessonOrderPreference(source.course)}
            timeZone={source.course.timeZone}
            onSaved={() => {
              setEditing(undefined);
              if (!source.assessments.some((row) => row.id === editing.id)) toExams();
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/** The one thing this answer suggests doing. Archived courses are only looked at. */
function nextAction({
  view,
  courses,
  sources,
  single,
  exam,
  cards: scoped,
}: {
  view: ProgressView;
  courses: ProgressCourse[];
  sources: ProgressSource[];
  single: boolean;
  exam?: CourseAssessment;
  /** The cards that exam covers. */
  cards?: ReadonlySet<string>;
}): { label: string; to: string } | undefined {
  const active = courses.filter((_, index) => !sources[index].course.archived);
  if (!active.length) return undefined;
  const dueIn = (course: ProgressCourse) => course.cards.filter((card) => card.due).length;
  const weak = weakest(active.flatMap((course) => course.cards)).slice(0, WEAK);

  if (!single) {
    if (view !== 'weakest' && view !== 'coming') return undefined;
    const score = (course: ProgressCourse) =>
      view === 'weakest'
        ? weak.filter((card) => card.courseId === course.id).length
        : dueIn(course);
    const course = active.reduce((best, next) => (score(next) > score(best) ? next : best));
    if (!score(course)) return undefined;
    return { label: `Study ${course.name}`, to: `/course/${course.id}/study` };
  }

  const [course] = active;
  const study = `/course/${course.id}/study`;
  if (!course.cards.length && !exam) return { label: 'Study', to: study };
  if (view === 'weakest') {
    const cards = weak.filter((card) => card.practise);
    if (cards.length)
      return {
        label: cards.length === 1 ? 'Study this card' : `Study these ${cards.length}`,
        to: `${study}?review=exam&cards=${cards.map((card) => encodeURIComponent(card.id)).join(',')}`,
      };
  }
  if (exam && exam.examDate !== undefined && scoped?.size)
    return {
      label: 'Study for this exam',
      to: `${study}?assessmentId=${encodeURIComponent(exam.id)}`,
    };
  const due = dueIn(course);
  return due && !exam && view === 'coming'
    ? { label: `Study ${countOf(due, 'due card')}`, to: `${study}?review=due` }
    : undefined;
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
