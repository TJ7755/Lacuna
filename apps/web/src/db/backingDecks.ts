import type { Transaction } from 'dexie';
import { emptyPerformance, updatePerformance } from '@lacuna/core/fsrs/grading';
import type {
  Card,
  CoursePerformance,
  SchedulingPerformance,
  SchedulingUnitRecord,
  UserPerformance,
} from '@lacuna/core/db/types';
import { db } from './schema';
import { schedulingUnitFromCourse, schedulingUnitFromLesson } from './schedulingUnitBuilder';
import { stampUpdatedAt, recordTombstone, recordTombstones } from './mutationStamp';

function schedulingUnitMeaningfullyChanged(
  previous: SchedulingUnitRecord,
  next: Omit<SchedulingUnitRecord, 'updatedAt'> & { updatedAt?: number },
): boolean {
  const keys = new Set<string>([...Object.keys(previous), ...Object.keys(next)]);
  for (const key of keys) {
    if (key === 'updatedAt') continue;
    const left = previous[key as keyof SchedulingUnitRecord];
    const right = next[key as keyof SchedulingUnitRecord];
    if (
      Object.is(left, right) ||
      ((left === null || left === undefined) && (right === null || right === undefined))
    ) {
      continue;
    }
    if (
      typeof left === 'object' &&
      left !== null &&
      typeof right === 'object' &&
      right !== null &&
      JSON.stringify(left) === JSON.stringify(right)
    ) {
      continue;
    }
    return true;
  }
  return false;
}

const emptyStats = () => ({
  runningMeanResponseTime: 0,
  runningStdDevResponseTime: 0,
  m2: 0,
  totalCorrectReviews: 0,
});

function asLegacyPerformance(
  id: string,
  row: Pick<
    UserPerformance,
    'runningMeanResponseTime' | 'runningStdDevResponseTime' | 'm2' | 'totalCorrectReviews'
  >,
  courseId?: string,
): UserPerformance {
  return { deckId: id, ...(courseId ? { courseId } : {}), ...row };
}

export async function getSchedulingUnit(
  courseId: string,
  lessonId: string | null = null,
): Promise<SchedulingUnitRecord | undefined> {
  const unit = await db.schedulingUnits.get(lessonId ?? courseId);
  return unit?.courseId === courseId && (unit.lessonId ?? null) === lessonId ? unit : undefined;
}

export async function performanceForCourseBackingDecks(
  courseId: string,
  cards: Card[],
): Promise<UserPerformance[]> {
  return performanceForCards(cards.filter((card) => card.courseId === courseId));
}

export async function performanceForCards(cards: Card[]): Promise<UserPerformance[]> {
  const ids = [
    ...new Set(cards.map((card) => card.schedulingUnitId).filter((id): id is string => !!id)),
  ];
  if (ids.length === 0) return [];
  if (ids.length > 32) {
    const idSet = new Set(ids);
    const all = await db.schedulingPerformance.toArray();
    return all
      .filter((row) => idSet.has(row.schedulingUnitId))
      .map((row) => asLegacyPerformance(row.schedulingUnitId, row, row.courseId));
  }
  const rows = await db.schedulingPerformance.bulkGet(ids);
  return rows.flatMap((row, index) =>
    row ? [asLegacyPerformance(ids[index], row, row.courseId)] : [],
  );
}

type ReviewPerformanceUnitKind = 'scheduling-unit' | 'course';

export function performanceForReviewUnits(
  ids: readonly string[],
  kind?: ReviewPerformanceUnitKind,
): Promise<Array<UserPerformance | undefined>> {
  return Promise.all(ids.map((id) => performanceForReviewUnit(id, kind)));
}

export async function performanceForReviewUnit(
  id: string,
  kind: ReviewPerformanceUnitKind = 'scheduling-unit',
): Promise<UserPerformance | undefined> {
  if (kind === 'course') {
    const row = await db.coursePerformance.get(id);
    return row ? asLegacyPerformance(id, row, id) : undefined;
  }
  const row = await db.schedulingPerformance.get(id);
  return row ? asLegacyPerformance(id, row, row.courseId) : undefined;
}

export function nextCoursePerformanceRow(
  id: string,
  responseTimeSec: number,
  existing: CoursePerformance | undefined,
): CoursePerformance & { deckId: string; updatedAt: number } {
  const next = updatePerformance(
    existing ? asLegacyPerformance(id, existing, id) : emptyPerformance(id),
    responseTimeSec,
  );
  return stampUpdatedAt({ courseId: id, ...next });
}

export function nextSchedulingPerformanceRow(
  id: string,
  responseTimeSec: number,
  existing: SchedulingPerformance | undefined,
  unit: Pick<SchedulingUnitRecord, 'courseId' | 'lessonId'> | undefined,
): SchedulingPerformance & { deckId: string; updatedAt: number } {
  const next = updatePerformance(
    existing ? asLegacyPerformance(id, existing, existing.courseId) : emptyPerformance(id),
    responseTimeSec,
  );
  return stampUpdatedAt({
    schedulingUnitId: id,
    ...(unit?.courseId ? { courseId: unit.courseId } : {}),
    ...(unit?.lessonId ? { lessonId: unit.lessonId } : {}),
    ...next,
  });
}

export async function updateReviewUnitPerformance(
  id: string,
  responseTimeSec: number,
  kind: ReviewPerformanceUnitKind = 'scheduling-unit',
): Promise<UserPerformance> {
  if (kind === 'course') {
    const existing = await db.coursePerformance.get(id);
    const row = nextCoursePerformanceRow(id, responseTimeSec, existing);
    await db.coursePerformance.put(row);
    return {
      deckId: id,
      courseId: id,
      runningMeanResponseTime: row.runningMeanResponseTime,
      runningStdDevResponseTime: row.runningStdDevResponseTime,
      m2: row.m2,
      totalCorrectReviews: row.totalCorrectReviews,
    };
  }
  const [existing, unit] = await Promise.all([
    db.schedulingPerformance.get(id),
    db.schedulingUnits.get(id),
  ]);
  const row = nextSchedulingPerformanceRow(id, responseTimeSec, existing, unit);
  await db.schedulingPerformance.put(row);
  return {
    deckId: id,
    runningMeanResponseTime: row.runningMeanResponseTime,
    runningStdDevResponseTime: row.runningStdDevResponseTime,
    m2: row.m2,
    totalCorrectReviews: row.totalCorrectReviews,
  };
}

export async function restoreReviewUnitPerformance(
  id: string,
  previous: UserPerformance | null,
  kind: ReviewPerformanceUnitKind = 'scheduling-unit',
  loadedUnit?: Pick<SchedulingUnitRecord, 'courseId' | 'lessonId'> | null,
): Promise<void> {
  // Undo of a review, not a user delete: restore the prior row unchanged and
  // do not tombstone a null previous (that is the undo of the first review).
  if (kind === 'course') {
    if (previous) {
      await db.coursePerformance.put({
        courseId: id,
        ...previous,
        updatedAt:
          'updatedAt' in previous && typeof previous.updatedAt === 'number'
            ? previous.updatedAt
            : 0,
      });
    } else await db.coursePerformance.delete(id);
    return;
  }
  if (!previous) {
    await db.schedulingPerformance.delete(id);
    return;
  }
  const unit = loadedUnit !== undefined ? loadedUnit : await db.schedulingUnits.get(id);
  await db.schedulingPerformance.put({
    schedulingUnitId: id,
    ...(unit?.courseId ? { courseId: unit.courseId } : {}),
    ...(unit?.lessonId ? { lessonId: unit.lessonId } : {}),
    ...previous,
    updatedAt:
      'updatedAt' in previous && typeof previous.updatedAt === 'number' ? previous.updatedAt : 0,
  });
}

export function findBackingDeck(courseId: string, lessonId: string | null) {
  return getSchedulingUnit(courseId, lessonId);
}

export async function findBackingDecks(
  courseId: string,
): Promise<Map<string | null, SchedulingUnitRecord>> {
  // A single indexed read replaces one IndexedDB request per lesson.
  const units = await db.schedulingUnits.where('courseId').equals(courseId).toArray();
  const result = new Map<string | null, SchedulingUnitRecord>();
  for (const unit of units) {
    const lessonId = unit.lessonId ?? null;
    if (unit.id === (lessonId ?? courseId)) result.set(lessonId, unit);
  }
  return result;
}

export function ensureLessonBackingDeck(courseId: string, lessonId: string): Promise<string> {
  return ensureUnit(courseId, lessonId);
}

export function ensureCourseBankBackingDeck(courseId: string): Promise<string> {
  return ensureUnit(courseId, null);
}

async function ensureUnit(courseId: string, lessonId: string | null): Promise<string> {
  if (!(await getSchedulingUnit(courseId, lessonId))) await syncCourseSchedulingUnits(courseId);
  const id = lessonId ?? courseId;
  if (!(await getSchedulingUnit(courseId, lessonId)))
    throw new Error('Scheduling unit could not be resolved.');
  return id;
}

export async function syncCourseSchedulingUnits(courseId: string): Promise<void> {
  const [course, lessons, assessments] = await Promise.all([
    db.courses.get(courseId),
    db.lessons.where('courseId').equals(courseId).toArray(),
    db.courseAssessments.where('courseId').equals(courseId).toArray(),
  ]);
  if (!course) return;
  const units = [
    schedulingUnitFromCourse(course, assessments),
    ...lessons.map((lesson) => schedulingUnitFromLesson(course, lesson, assessments)),
  ];
  const existing = await db.schedulingUnits.bulkGet(units.map((unit) => unit.id));
  const now = Date.now();
  await db.schedulingUnits.bulkPut(
    units.map((unit, index) => {
      const previous = existing[index];
      const next = {
        ...unit,
        ...(previous?.lastInteractedAt !== undefined
          ? { lastInteractedAt: previous.lastInteractedAt }
          : {}),
      };
      if (!previous) return stampUpdatedAt(next, now);
      if (
        typeof previous.updatedAt === 'number' &&
        !schedulingUnitMeaningfullyChanged(previous, next)
      ) {
        return { ...next, updatedAt: previous.updatedAt };
      }
      return stampUpdatedAt(next, now);
    }),
  );
  if (!(await db.coursePerformance.get(courseId))) {
    await db.coursePerformance.put(stampUpdatedAt({ courseId, ...emptyStats() }, now));
  }
  const performance = await db.schedulingPerformance.bulkGet(units.map((unit) => unit.id));
  const missing: SchedulingPerformance[] = units.flatMap((unit, index) =>
    performance[index]
      ? []
      : [
          stampUpdatedAt(
            {
              schedulingUnitId: unit.id,
              ...(unit.courseId ? { courseId: unit.courseId } : {}),
              ...(unit.lessonId ? { lessonId: unit.lessonId } : {}),
              ...emptyStats(),
            },
            now,
          ),
        ],
  );
  if (missing.length > 0) await db.schedulingPerformance.bulkPut(missing);
}

export async function removeLessonSchedulingUnit(
  lessonId: string,
  tx?: Transaction,
): Promise<void> {
  // Tombstones are recorded only when the caller passes its open transaction.
  // deleteCourse / deleteLesson record them at the call site otherwise.
  if (tx) {
    await recordTombstone(tx, 'schedulingUnits', lessonId);
    await recordTombstone(tx, 'schedulingPerformance', lessonId);
  }
  await db.schedulingUnits.delete(lessonId);
  await db.schedulingPerformance.delete(lessonId);
}

export async function removeCourseSchedulingUnits(
  courseId: string,
  lessonIds: readonly string[],
  tx?: Transaction,
): Promise<void> {
  // Tombstones are recorded only when the caller passes its open transaction.
  // deleteCourse / deleteLesson record them at the call site otherwise.
  const ids = [courseId, ...lessonIds];
  if (tx) {
    await recordTombstones(tx, 'schedulingUnits', ids);
    await recordTombstone(tx, 'coursePerformance', courseId);
    await recordTombstones(tx, 'schedulingPerformance', ids);
  }
  await db.schedulingUnits.bulkDelete(ids);
  await db.coursePerformance.delete(courseId);
  await db.schedulingPerformance.bulkDelete(ids);
}
