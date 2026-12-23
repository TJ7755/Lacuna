import '../course/coursePage.css';
import '../course/courseRows.css';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { courseLessonOrderPreference } from '@lacuna/core/course/lessonOrder';
import type { ReviewHistoryEntry } from '@lacuna/core/db/reviewHistory';
import type { CourseAssessment } from '@lacuna/core/db/types';
import { isUpcomingExamDate } from '@lacuna/core/fsrs/examDate';
import { clampResponseTimeSec } from '@lacuna/core/fsrs/grading';
import { isLeech } from '@lacuna/core/fsrs/leech';
import { DEFAULT_REVIEW_SECONDS } from '@lacuna/core/fsrs/stats';
import {
  progressCards,
  progressExams,
  progressPast,
  type ProgressCard,
  type ProgressSource,
} from '../../course/progressCards';
import { usePageShortcuts } from '../../hooks/usePageShortcuts';
import { useCourseColours } from '../../state/ShellCourseData';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { useCourseConceptPractice } from '../../state/useCourseConceptPractice';
import { hasCloze, renderClozeFront } from '../../utils/cloze';
import { plainText } from '../../utils/plainText';
import { countOf } from '../../utils/plural';
import { AssessmentPathEditor } from '../course/AssessmentPathEditor';
import { CourseFoot } from '../course/CourseFoot';
import { Button } from '../ui/Button';
import { EditableName } from '../ui/EditableName';
import type { ProgressCourse, ProgressTopic, ProgressView } from './chart';
import { dayOf, monthsBetween } from './days';
import { WEAK, weakest } from './plan';
import { ProgressChart, type ChartHandle } from './ProgressChart';
import { hasTopics, partsOf, progressTopics } from './topics';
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

/** The chart, and what to do next at the foot. */
export function ProgressPage({
  sources,
  history,
  now,
  single,
  assessmentId,
  onScope,
  onNeedHistory,
}: {
  sources: ProgressSource[];
  history?: readonly ReviewHistoryEntry[];
  now: number;
  /** One course fills the chart; otherwise each is a row of it. */
  single: boolean;
  /** The exam the page is about, which measures its own cards on its own date. */
  assessmentId?: string;
  /** Changes that exam, or leaves it for the whole course. */
  onScope?: (assessmentId: string | undefined) => void;
  /** Requested when a view needs full per-review history (Coming up or Past month). */
  onNeedHistory?: () => void;
}) {
  const navigate = useNavigate();
  const colours = useCourseColours();
  const [motionSpeed] = useMotionSpeed();
  const m = speedMultiplier(motionSpeed);
  const [chosen, setChosen] = useState<ProgressView>('groups');
  const [looksBack, setLooksBack] = useState(false);
  const [adding, setAdding] = useState(false);
  const [naming, setNaming] = useState<string>();
  const [editing, setEditing] = useState<CourseAssessment>();
  const [months, setMonths] = useState(0);
  /** The topics gone into, outermost first. */
  const [trail, setTrail] = useState<string[]>([]);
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
    setTrail([]);
    if (next !== 'date') setAdding(false);
    else if (!adding)
      setMonths(
        exam?.examDate === undefined
          ? 0
          : Math.max(0, monthsBetween(planning.dates!.today, dayOf(exam.examDate, exam.timeZone))),
      );
    if (next === 'month') {
      onNeedHistory?.();
      setLooksBack(true);
    }
  };
  useEffect(() => {
    if (chosen !== 'coming' || history !== undefined || !onNeedHistory) return;
    if (m === 0) {
      onNeedHistory();
      return;
    }
    // Wait until the bars settle so bulk reviewHistory loading never stalls the transition.
    const timer = window.setTimeout(onNeedHistory, Math.round(700 * m));
    return () => window.clearTimeout(timer);
  }, [chosen, history, m, onNeedHistory]);
  const toExams = () => {
    onScope?.(undefined);
    setView('exams');
  };
  const topical = single && sources.some(hasTopics);
  // One exam has nothing to compare, so that question goes while it is chosen.
  const view =
    (exam && chosen === 'exams') ||
    (chosen === 'topics' && !topical) ||
    (chosen === 'date' && !adding && !planning.canDate)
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
      looksBack && history !== undefined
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
      history?.length
        ? history.reduce((sum, entry) => sum + clampResponseTimeSec(entry.responseTimeSec), 0) /
          history.length
        : DEFAULT_REVIEW_SECONDS,
    [history],
  );
  const practice = useCourseConceptPractice(view === 'topics' ? sources[0]?.course.id : undefined);
  const examId = exam?.id;
  const topics = useMemo(() => {
    if (view !== 'topics') return undefined;
    const [record] = sources;
    let parts = progressTopics(record, practice);
    let of: ProgressTopic | undefined;
    for (const id of trail) {
      const next = parts.find((part) => part.id === id);
      if (!next) break;
      of = next;
      parts = partsOf(next);
    }
    const study = ({ id }: ProgressTopic) =>
      `/course/${record.course.id}/study?${new URLSearchParams({
        specificationPoint: id,
        ...(examId ? { assessmentId: examId } : {}),
      })}`;
    return { parts, of, study: record.course.archived ? undefined : study };
  }, [view, sources, practice, trail, examId]);
  const topic = topics?.of;
  const onTopic = useCallback((id: string) => setTrail((now) => [...now, id]), []);
  const { plan, dates } = planning;
  const input = useMemo(
    () => ({
      courses,
      single,
      past,
      secondsPerCard,
      now,
      exam: plan,
      topics,
      dates: dates && { ...dates, from: months },
    }),
    [courses, single, past, secondsPerCard, now, plan, topics, dates, months],
  );

  const learnt = courses.some((course) => course.cards.length > 0);
  // An exam can be set up before any of its cards are learnt.
  const charted = learnt || adding || planning.canDate;
  // While a new exam waits for its day there is only that to answer.
  const views = [
    { value: 'groups' as const, label: single ? 'Lessons' : 'Courses' },
    ...(learnt
      ? [
          ...(topical ? [{ value: 'topics' as const, label: 'Topics' }] : []),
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
    : topic
      ? topics?.study && { label: 'Study this topic', to: topics.study(topic) }
      : nextAction({ view, courses, sources, single, exam, cards: examCards });
  const oftenMissed =
    view === 'weakest' &&
    sources.some(({ course, cards }) => cards.some((card) => isLeech(card, course.leechThreshold)));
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
            onTopic={onTopic}
            onMonths={onMonths}
            onBack={
              adding
                ? stopAdding
                : view === 'date'
                  ? () => setView('groups')
                  : topic
                    ? () => setTrail(trail.slice(0, -1))
                    : exam && toExams
            }
          />
        </div>
      ) : (
        <p className="course-empty">No cards learnt yet</p>
      )}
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
                {topic && (
                  <Button variant="ghost" onClick={() => setTrail([])}>
                    All topics
                  </Button>
                )}
                {oftenMissed && (
                  <Button
                    variant="ghost"
                    aria-label="Often missed across all courses"
                    onClick={() => void navigate('/search?filter=leech')}
                  >
                    Often missed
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
