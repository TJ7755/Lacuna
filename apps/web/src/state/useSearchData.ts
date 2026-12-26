import Dexie from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { replacementLifecycle } from '../db/replacementLifecycle';
import { finalAssessmentForCourse, hydrateCourse } from '../db/assessmentMigration';
import { getRetainedShellProgressSnapshot } from './ShellCourseData';
import type {
  Card,
  Course,
  CourseAssessment,
  CourseRecord,
  Lesson,
  Note,
} from '@lacuna/core/db/types';
import type { QuestionDefinition } from '@lacuna/core/questions/types';
import type { QuestionSetRecord } from '@lacuna/core/questions/questionSetCodec';

export interface SearchData {
  cards: Card[];
  courses: Course[];
  lessons: Lesson[];
  notes: Note[];
  questions: QuestionDefinition[];
  questionSets: QuestionSetRecord[];
}

interface SearchSupplement {
  notes: Note[];
  questions: QuestionDefinition[];
  questionSets: QuestionSetRecord[];
}

const RETAINED_SEARCH_TTL_MS = 5 * 60_000;
let retainedSearchData: { value: SearchData; epoch: number; cachedAt: number } | undefined;
let retainedSupplement: { value: SearchSupplement; epoch: number; cachedAt: number } | undefined;
let searchMutationEpoch = 0;
let supplementMutationEpoch = 0;

function clearRetainedSearchData(): void {
  retainedSearchData = undefined;
  retainedSupplement = undefined;
  searchMutationEpoch += 1;
  supplementMutationEpoch += 1;
}

db.on('close', clearRetainedSearchData);
replacementLifecycle.register({
  invalidate: clearRetainedSearchData,
  quiesce() {},
  clear: clearRetainedSearchData,
});
Dexie.on('storagemutated', (changedParts) => {
  searchMutationEpoch += 1;
  const prefix = `idb://${db.name}/`;
  for (const key of Object.keys(changedParts)) {
    if (
      key.startsWith(`${prefix}notes/`) ||
      key.startsWith(`${prefix}questions/`) ||
      key.startsWith(`${prefix}questionSets/`)
    ) {
      supplementMutationEpoch += 1;
      break;
    }
  }
});

function readFreshRetainedSearchData(): SearchData | undefined {
  if (!retainedSearchData) return undefined;
  if (
    retainedSearchData.epoch !== searchMutationEpoch ||
    Date.now() - retainedSearchData.cachedAt > RETAINED_SEARCH_TTL_MS
  ) {
    retainedSearchData = undefined;
    return undefined;
  }
  return retainedSearchData.value;
}

function readFreshSupplement(): SearchSupplement | undefined {
  if (!retainedSupplement) return undefined;
  if (
    retainedSupplement.epoch !== supplementMutationEpoch ||
    Date.now() - retainedSupplement.cachedAt > RETAINED_SEARCH_TTL_MS
  ) {
    retainedSupplement = undefined;
    return undefined;
  }
  return retainedSupplement.value;
}

function hydrateCourses(records: CourseRecord[], assessments: CourseAssessment[]): Course[] {
  return records.map((record) =>
    hydrateCourse(record, finalAssessmentForCourse(record.id, assessments)),
  );
}

/**
 * All Course/Lesson entities needed by the global search surfaces.
 */
export function useSearchData(): SearchData | undefined {
  return useLiveQuery(async () => {
    const shell = getRetainedShellProgressSnapshot();
    if (shell) {
      let supplement = readFreshSupplement();
      if (!supplement) {
        const startEpoch = supplementMutationEpoch;
        const [notes, questions, questionSets] = await db.transaction(
          'r',
          [db.notes, db.questions, db.questionSets],
          () =>
            Promise.all([db.notes.toArray(), db.questions.toArray(), db.questionSets.toArray()]),
        );
        supplement = {
          notes,
          questions: questions.filter((question) => !question.migratedToSetId),
          questionSets,
        };
        if (startEpoch === supplementMutationEpoch) {
          retainedSupplement = { value: supplement, epoch: startEpoch, cachedAt: Date.now() };
        }
      }
      return {
        cards: shell.cards,
        courses: [...shell.courses].sort((a, b) => a.createdAt - b.createdAt),
        lessons: [...shell.lessons].sort((a, b) => a.orderIndex - b.orderIndex),
        notes: supplement.notes,
        questions: supplement.questions,
        questionSets: supplement.questionSets,
      };
    }

    const fresh = readFreshRetainedSearchData();
    if (fresh) return fresh;
    const startEpoch = searchMutationEpoch;
    const [cards, records, assessments, lessons, notes, questions, questionSets] =
      await db.transaction(
        'r',
        [
          db.cards,
          db.courses,
          db.courseAssessments,
          db.lessons,
          db.notes,
          db.questions,
          db.questionSets,
        ],
        () =>
          Promise.all([
            db.cards.toArray(),
            db.courses.orderBy('createdAt').toArray(),
            db.courseAssessments.toArray(),
            db.lessons.orderBy('orderIndex').toArray(),
            db.notes.toArray(),
            db.questions.toArray(),
            db.questionSets.toArray(),
          ]),
      );
    const value: SearchData = {
      cards,
      courses: hydrateCourses(records, assessments),
      lessons,
      notes,
      questions: questions.filter((question) => !question.migratedToSetId),
      questionSets,
    };
    if (startEpoch === searchMutationEpoch) {
      retainedSearchData = { value, epoch: startEpoch, cachedAt: Date.now() };
    }
    return value;
  }, []);
}
