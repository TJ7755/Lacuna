import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CourseAssessment } from '@lacuna/core/db/types';
import { resolveAssessmentCoverage } from '@lacuna/core/course/assessmentCoverage';
import { courseLessonOrderPreference, resolveLessonOrder } from '@lacuna/core/course/lessonOrder';
import { isUpcomingExamDate } from '@lacuna/core/fsrs/examDate';
import { rAtExam } from '@lacuna/core/fsrs/forwardSim';
import { modelOf } from '@lacuna/core/fsrs/fsrs';
import { isLearnerOwnedCheckpoint } from '../../course/assessmentOwnership';
import {
  coverageChanges,
  lessonsAfter,
  newExamName,
  type CoverageBefore,
} from '../../course/examCoverage';
import { canEditLessons } from '../../course/lessonViewMode';
import type { ProgressCard, ProgressSource } from '../../course/progressCards';
import { createCourseAssessment, updateCourseAssessment } from '../../db/assessmentRepository';
import { db } from '../../db/schema';
import { useCourseColours } from '../../state/ShellCourseData';
import { useToast } from '../ui/Toast';
import { mean, type PlanDates, type PlanExam } from './chart';
import { dayOf, onDay } from './days';

const same = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
  a.size === b.size && [...a].every((id) => b.has(id));

/** Reads and changes one exam of a course from the Progress chart, or adds a new one. */
export function useExamPlanning(
  source: ProgressSource | undefined,
  assessmentId: string | undefined,
  /** Every learnt card of the course, on the exam's date when it has one. */
  measured: ProgressCard[],
  now: number,
) {
  const { notify } = useToast();
  const colours = useCourseColours();
  const course = source?.course;
  const lineageId = course?.distributedCopy?.lineageId;
  const mapping = useLiveQuery(
    () => (lineageId ? db.lineageIdMappings.get(lineageId) : undefined),
    [lineageId],
  );
  const everyExam = useLiveQuery(async () => {
    const [exams, courses] = await Promise.all([
      db.courseAssessments.toArray(),
      db.courses.toArray(),
    ]);
    const names = new Map(courses.filter((row) => !row.archived).map((row) => [row.id, row.name]));
    return { exams: exams.filter((row) => names.has(row.courseId)), names };
  }, []);

  const exam = source?.assessments.find((row) => row.id === assessmentId);
  const open = !!course && !course.archived;
  const unlocked = open && canEditLessons(course);
  const own = !!exam && open && isLearnerOwnedCheckpoint(course, exam, mapping);
  const editable = unlocked || own;
  const timeZone = exam?.timeZone ?? course?.timeZone;

  const order = useMemo(
    () =>
      source ? resolveLessonOrder(source.lessons, courseLessonOrderPreference(source.course)) : [],
    [source],
  );
  const saved = useMemo(() => {
    if (!source || !exam) return undefined;
    return new Set(
      resolveAssessmentCoverage(
        exam,
        source.lessons,
        source.cards,
        source.links,
        courseLessonOrderPreference(source.course),
        { course: source.course, concepts: source.concepts },
      ).coveredLessons.map((lesson) => lesson.id),
    );
  }, [source, exam]);

  // A choice shows at once and is saved behind it, one change after another.
  const [wanted, setWanted] = useState<{ exam: string; lessons: Set<string> }>();
  const saves = useRef({ waiting: 0, last: Promise.resolve() });
  const before = useRef(new Map<string, CoverageBefore>());
  useEffect(() => {
    if (!saves.current.waiting) setWanted(undefined);
  }, [saved]);
  const lessons = useMemo(() => {
    const next = wanted && wanted.exam === exam?.id ? wanted.lessons : saved;
    return next ?? new Set<string>();
  }, [wanted, exam, saved]);

  /** The cards those lessons put in the exam, whether or not the choice has been saved yet. */
  const cards = useMemo(() => {
    if (!source || !exam) return new Set<string>();
    const covering =
      saved && same(saved, lessons)
        ? exam
        : ({
            ...exam,
            coverageMode: 'custom',
            lessonIds: [...lessons],
            specificationPaperId: undefined,
            specificationPointIds: undefined,
          } as CourseAssessment);
    return new Set(
      resolveAssessmentCoverage(
        covering,
        source.lessons,
        source.cards,
        source.links,
        courseLessonOrderPreference(source.course),
        { course: source.course, concepts: source.concepts },
      ).cards.map((card) => card.id),
    );
  }, [source, exam, saved, lessons]);

  const latest = useRef(lessons);
  latest.current = lessons;

  const failed = (error: unknown) =>
    notify(error instanceof Error ? error.message : 'Could not save the exam.', 'negative');
  const change = (changes: Partial<CourseAssessment>) =>
    own
      ? updateCourseAssessment(exam!.id, changes, { learnerOwnedOnly: true })
      : updateCourseAssessment(exam!.id, changes);

  const chooseLesson = (lessonId: string, upTo: boolean) => {
    if (!source || !exam || !editable) return;
    const ids = order.map((lesson) => lesson.id);
    const next = lessonsAfter(ids, latest.current, lessonId, upTo);
    if (!next || same(next, latest.current)) return;
    let was = before.current.get(exam.id);
    if (!was) {
      was = {
        ...(exam.coverageMode === 'prefix' && saved ? { following: [...saved] } : {}),
        excludedCardIds: exam.excludedCardIds,
      };
      before.current.set(exam.id, was);
    }
    latest.current = next;
    setWanted({ exam: exam.id, lessons: next });
    const changes = coverageChanges(next, ids, was, source.cards, source.links);
    const queue = saves.current;
    queue.waiting++;
    queue.last = queue.last
      .then(() => change(changes))
      .catch((error: unknown) => {
        failed(error);
        setWanted(undefined);
      })
      .finally(() => {
        queue.waiting--;
      });
  };

  const chooseDay = async (day: string) => {
    if (!exam || !open) return;
    await change({
      schedulingMode: undefined,
      examDate: onDay(day, Date.now(), timeZone, exam.examDate),
      timeZone,
    }).catch(failed);
  };

  /** Makes an exam on this day and answers with its id. Giving a course its first date dates its final. */
  const add = async (day: string): Promise<{ id: string; named: boolean } | undefined> => {
    if (!source || !open) return undefined;
    const examDate = onDay(day, Date.now(), course.timeZone);
    const final = source.assessments.find((row) => row.kind === 'final');
    try {
      if (final && !source.assessments.some((row) => isUpcomingExamDate(row.examDate, now))) {
        await updateCourseAssessment(final.id, {
          schedulingMode: undefined,
          examDate,
          timeZone: course.timeZone,
        });
        return { id: final.id, named: true };
      }
      const made = await createCourseAssessment(
        course.id,
        newExamName(source.assessments),
        examDate,
        {
          timeZone: course.timeZone,
          ...(unlocked
            ? { coverageMode: 'prefix' }
            : { coverageMode: 'custom', lessonIds: order.map((lesson) => lesson.id) }),
        },
      );
      return { id: made.id, named: false };
    } catch (error) {
      failed(error);
      return undefined;
    }
  };

  const plan: PlanExam | undefined = useMemo(
    () =>
      exam && {
        // A specification decides its own cards, so there are no lessons to choose.
        editable: editable && exam.coverageMode !== 'specification' && order.length > 0,
        lessons,
        cards,
        measured,
        ...(exam.examDate === undefined ? {} : { date: exam.examDate }),
        ...(timeZone ? { timeZone } : {}),
      },
    [exam, editable, order, lessons, cards, measured, timeZone],
  );

  const dates = useMemo((): Omit<PlanDates, 'from'> | undefined => {
    if (!source) return undefined;
    const taken = new Map<string, { name: string; hue: string }[]>();
    for (const row of everyExam?.exams ?? []) {
      if (row.examDate === undefined || row.id === exam?.id) continue;
      const day = dayOf(row.examDate, row.timeZone ?? timeZone);
      const mine = row.courseId === source.course.id;
      const list = taken.get(day) ?? [];
      list.push({
        name: mine ? row.name : `${everyExam!.names.get(row.courseId)}, ${row.name}`,
        hue: colours.get(row.courseId) ?? 'hsl(var(--series-1))',
      });
      taken.set(day, list);
    }
    const learnt = new Set(measured.map((card) => card.id));
    const counted = source.cards.filter(
      (card) => learnt.has(card.id) && (!exam || cards.has(card.id)),
    );
    const model = modelOf(source.course.fsrsParameters);
    return {
      today: dayOf(now, timeZone),
      ...(exam?.examDate === undefined ? {} : { chosen: dayOf(exam.examDate, timeZone) }),
      taken,
      recallOn: (day) => {
        if (!counted.length) return undefined;
        const at = onDay(day, now, timeZone, exam?.examDate);
        return mean(counted.map((card) => rAtExam(card, at, now, model) ?? 0));
      },
    };
  }, [source, everyExam, exam, cards, measured, colours, now, timeZone]);

  return {
    exam,
    plan,
    dates,
    /** Whether its name, lessons and place can change, or only its date. */
    editable,
    learnerOwned: own,
    canDate: !!exam && open,
    canAdd: open && order.length > 0,
    lessonOrder: order,
    chooseLesson,
    chooseDay,
    rename: (name: string) => change({ name }),
    add,
  };
}
