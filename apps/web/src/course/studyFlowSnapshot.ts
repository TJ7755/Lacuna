import type { TechniqueId } from '@lacuna/core/questions/techniqueTags';
import { earlierLessonIds } from './courseEntry';
import { catchUpPracticePool } from './catchUpPractice';
import { buildStudyReadiness, type StudyReadiness } from './studyReadiness';
import { lessonCardMembershipByLesson } from '@lacuna/core/course/lessonMembership';
import type {
  Card,
  Course,
  LessonCardExposure,
  LessonCardLink,
  PracticeMilestone,
  PracticeNode,
} from '@lacuna/core/db/types';
import {
  isUpcomingExamDate,
  resolveLessonExamDates,
  type ExamDateContext,
} from '@lacuna/core/fsrs/examDate';
import { DEFAULT_REVIEW_SECONDS } from '@lacuna/core/fsrs/stats';
import { isAvailable, studyPool } from '@lacuna/core/fsrs/eligibility';
import type { ReviewActivity } from '@lacuna/core/fsrs/heatmap';
import { isObjectiveComplete, makeObjectiveContext } from '@lacuna/core/fsrs/objective';
import type { ConceptPracticeNeeds } from '../questions/techniqueEvidence';
import type { PathNode, PracticePathNode } from './path';
import { assessmentPracticeOptions, type AssessmentPracticeOption } from './assessmentPractice';
import {
  countsForDirectLessonCompletion,
  dueReviewPool,
  examPracticePool,
  eligiblePracticePool,
  practiceCardScope,
  practiceReadiness,
  practiceScopeVersion,
} from './studyPools';

export interface StudyFlowPracticeState {
  nodeKey: string;
  nodeType: PracticePathNode['nodeType'];
  label: string;
  scopeLessonIds: ReadonlySet<string>;
  sessionScopeLessonIds: ReadonlySet<string>;
  assessmentOptions: AssessmentPracticeOption[];
  scopeVersion: string;
  totalCount: number;
  securedCount: number;
  eligibleCount: number;
  completed: boolean;
  active: boolean;
}

export type StudyQuestionTarget =
  { conceptId: string; techniqueId?: never } | { techniqueId: TechniqueId; conceptId?: never };

export interface CourseStudyFlowSnapshot {
  courseId: string;
  /** Routing history, including declared school coverage; never a mastery judgement. */
  hasStudyHistory: boolean;
  studyStartLessonId?: string;
  hasStartedCurrentLesson?: boolean;
  reviewLimitReached?: boolean;
  learnFirst?: boolean;
  priorKnowledgeLessonIds: ReadonlySet<string>;
  catchUpEligibleCount?: number;
  /** Earlier work within the adaptive daily allocation, ahead of independent questions. */
  catchUpPriorityCount?: number;
  readiness?: StudyReadiness;
  archived: boolean;
  nodes: PathNode[];
  /** Lessons with members but no cards that can enter the session right now. */
  unavailableLessonIds?: ReadonlySet<string>;
  practiceByKey: ReadonlyMap<string, StudyFlowPracticeState>;
  activeManualNodeKeys: ReadonlySet<string>;
  completedManualNodeKeys: ReadonlySet<string>;
  recurringPracticeEligibleCount: number;
  examPracticeEligibleCount: number;
  /** Earliest exam lesson whose cards have not all been learned. */
  examPriority?: { examDate: number; lessonId: string };
  cardCount: number;
  /** Cards behind recurringPracticeEligibleCount, for lesson-level due counts. */
  dueReviewCardIds: ReadonlySet<string>;
  assessmentOptions: AssessmentPracticeOption[];
  questionOptions?: Array<
    StudyQuestionTarget & {
      name: string;
      repairLessonId?: string;
      examDate?: number;
      needs?: ConceptPracticeNeeds;
      unfinished?: boolean;
    }
  >;
  questionScopeConceptIds?: string[];
  questionScopeLessonIds?: string[];
  questionPracticeExhausted?: boolean;
}

interface BuildCoursePracticeStatesInput {
  course: Course;
  nodes: PathNode[];
  cards: Card[];
  links: LessonCardLink[];
  exposures: LessonCardExposure[];
  examDateContext: ExamDateContext;
  meanReviewSeconds: number;
  practiceMilestones?: PracticeMilestone[];
  now?: number;
}

export interface BuildCourseStudyFlowSnapshotInput extends BuildCoursePracticeStatesInput {
  activity?: ReviewActivity;
  reviewsToday?: number;
}

/** Course-wide mean across the distinct scheduling units owning its cards. */
export function courseMeanReviewSeconds(
  cards: readonly Card[],
  deckSeconds: ReadonlyMap<string, number>,
): number {
  let sum = 0;
  let count = 0;
  const seen = new Set<string>();
  for (const card of cards) {
    if (!card.schedulingUnitId || seen.has(card.schedulingUnitId)) continue;
    seen.add(card.schedulingUnitId);
    const seconds = deckSeconds.get(card.schedulingUnitId);
    if (seconds === undefined) continue;
    sum += seconds;
    count += 1;
  }
  return count > 0 ? sum / count : DEFAULT_REVIEW_SECONDS;
}

/** Lesson prefix represented by a curricular Practice node. */
export function practicePrefixLessonIds(
  nodes: readonly PathNode[],
  practiceNodeKey: string,
): ReadonlySet<string> {
  const result = new Set<string>();
  for (const node of nodes) {
    if (
      (node.nodeType === 'practice-auto' || node.nodeType === 'practice-manual') &&
      node.nodeKey === practiceNodeKey
    ) {
      break;
    }
    if (node.nodeType === 'lesson') result.add(node.id);
  }
  return result;
}

function thresholdMinutes(course: Course, nearestAssessmentDate?: number): number {
  return nearestAssessmentDate !== undefined
    ? course.practiceThresholdMinutesNear
    : course.practiceThresholdMinutesFar;
}

/**
 * A curricular milestone keeps its fixed path prefix, while
 * its live session uses the current reached scope; later lessons cannot rewrite
 * or revive the earlier milestone.
 */
export function buildCoursePracticeStates({
  course,
  nodes,
  cards,
  links,
  exposures,
  examDateContext,
  meanReviewSeconds,
  practiceMilestones = [],
  now = Date.now(),
}: BuildCoursePracticeStatesInput) {
  const milestoneByKey = new Map(
    practiceMilestones.map((milestone) => [milestone.nodeKey, milestone]),
  );
  const reachedLessonIds = new Set(
    nodes
      .filter((node) => node.nodeType === 'lesson' && node.status !== 'locked')
      .map((node) => node.id),
  );
  const lessons = [...examDateContext.lessonsById.values()];
  const earlier = earlierLessonIds(
    course.studyStartLessonId,
    lessons,
    nodes.flatMap((node) => (node.nodeType === 'lesson' ? [node.id] : [])),
    course.schoolCoveredLessonIds,
  );
  const curricularReachedLessonIds = new Set(
    [...reachedLessonIds].filter((id) => !earlier.has(id)),
  );
  const assessmentContext = {
    course,
    concepts: examDateContext.specificationContext?.concepts,
    assessments: examDateContext.courseAssessments,
    lessons,
    cards,
    links,
    exposures,
    reachedLessonIds,
    priorKnowledgeLessonIds: earlier,
    now,
  };
  const sessionScopeFor = (practiceNode?: PracticeNode) =>
    practiceCardScope(
      cards,
      links,
      exposures,
      {
        reachedLessonIds: curricularReachedLessonIds,
        practiceNode,
        requireExposure: course.learnFirst !== false,
      },
      now,
      course.leechThreshold,
    );
  let automaticSessionScope: Card[] | undefined;
  const provisional: Array<
    StudyFlowPracticeState & { manual: boolean; pathIndex: number; nearestAssessmentDate?: number }
  > = [];

  for (const [pathIndex, node] of nodes.entries()) {
    if (node.nodeType !== 'practice-auto' && node.nodeType !== 'practice-manual') continue;
    if (earlier.size > 0 && (!node.afterLessonId || earlier.has(node.afterLessonId))) continue;
    const scopeLessonIds = new Set(
      [...practicePrefixLessonIds(nodes, node.nodeKey)].filter((id) => !earlier.has(id)),
    );
    const scope = practiceCardScope(
      cards,
      links,
      exposures,
      {
        reachedLessonIds: scopeLessonIds,
        practiceNode: node.practiceNode,
        requireExposure: course.learnFirst !== false,
      },
      now,
      course.leechThreshold,
    );
    const scopeVersion = practiceScopeVersion(scope);
    const readiness = practiceReadiness(scope, course, examDateContext, now);
    const sessionScopeLessonIds = node.practiceNode?.lessonIds
      ? new Set(
          node.practiceNode.lessonIds.filter((lessonId) =>
            curricularReachedLessonIds.has(lessonId),
          ),
        )
      : curricularReachedLessonIds;
    const sessionScope =
      node.nodeType === 'practice-auto'
        ? (automaticSessionScope ??= sessionScopeFor())
        : sessionScopeFor(node.practiceNode);
    const assessmentOptions = assessmentPracticeOptions(assessmentContext, sessionScope);
    const sessionEligibleCount = eligiblePracticePool(
      sessionScope,
      course,
      examDateContext,
      now,
    ).length;
    const milestone = milestoneByKey.get(node.nodeKey) ?? node.milestone;
    provisional.push({
      nodeKey: node.nodeKey,
      nodeType: node.nodeType,
      label: node.practiceNode?.name ?? 'Practice',
      scopeLessonIds,
      sessionScopeLessonIds,
      assessmentOptions,
      scopeVersion,
      totalCount: readiness.totalCardCount,
      securedCount: readiness.securedCardCount,
      eligibleCount: sessionEligibleCount,
      completed:
        milestone?.completedAt !== undefined &&
        (milestone.scopeVersion === scopeVersion ||
          // Milestones written before #358 carry the live session fingerprint. Honour one
          // only while that exact scope still holds, so it can never complete a checkpoint
          // it did not cover; otherwise the step is offered once and rewritten correctly.
          (sessionScope.length > 0 &&
            milestone.scopeVersion === practiceScopeVersion(sessionScope))),
      active: false,
      manual: node.nodeType === 'practice-manual',
      pathIndex,
      nearestAssessmentDate: assessmentOptions[0]?.examDate,
    });
  }

  const firstLockedLessonIndex = nodes.findIndex(
    (node) => node.nodeType === 'lesson' && node.status === 'locked' && !earlier.has(node.id),
  );
  const lastRelevantUrgentManual = [...provisional]
    .reverse()
    .find(
      (practice) =>
        practice.manual &&
        !practice.completed &&
        practice.eligibleCount > 0 &&
        practice.nearestAssessmentDate !== undefined &&
        (firstLockedLessonIndex < 0 || practice.pathIndex < firstLockedLessonIndex),
    )?.nodeKey;

  const practiceByKey = new Map<string, StudyFlowPracticeState>();
  for (const practice of provisional) {
    const workloadMinutes = (practice.eligibleCount * meanReviewSeconds) / 60;
    const workloadThreshold = thresholdMinutes(course, practice.nearestAssessmentDate);
    const active = practice.manual
      ? !practice.completed &&
        practice.eligibleCount > 0 &&
        (workloadMinutes >= workloadThreshold || practice.nodeKey === lastRelevantUrgentManual)
      : !practice.completed && practice.eligibleCount > 0;
    const state: StudyFlowPracticeState = {
      nodeKey: practice.nodeKey,
      nodeType: practice.nodeType,
      label: practice.label,
      scopeLessonIds: practice.scopeLessonIds,
      sessionScopeLessonIds: practice.sessionScopeLessonIds,
      assessmentOptions: practice.assessmentOptions,
      scopeVersion: practice.scopeVersion,
      totalCount: practice.totalCount,
      securedCount: practice.securedCount,
      eligibleCount: practice.eligibleCount,
      completed: practice.completed,
      active,
    };
    practiceByKey.set(practice.nodeKey, state);
  }

  return { assessmentContext, practiceByKey };
}

/** Plan a Study session from the authoritative course snapshot. */
export function buildCourseStudyFlowSnapshot(
  input: BuildCourseStudyFlowSnapshotInput,
): CourseStudyFlowSnapshot {
  const {
    course,
    nodes,
    cards,
    links,
    exposures,
    examDateContext,
    activity,
    reviewsToday = 0,
    now = Date.now(),
  } = input;
  const { assessmentContext, practiceByKey } = buildCoursePracticeStates({ ...input, now });
  const { lessons, priorKnowledgeLessonIds: earlier, reachedLessonIds } = assessmentContext;
  const membership = lessonCardMembershipByLesson(
    nodes.filter((node) => node.nodeType === 'lesson'),
    cards,
    links,
  );
  let examPriority: CourseStudyFlowSnapshot['examPriority'];
  const dates = resolveLessonExamDates(lessons, cards, examDateContext, now);
  const lessonDates = new Map(lessons.map((lesson, index) => [lesson.id, dates[index]]));
  const unavailableLessonIds = new Set<string>();
  const exposedByLesson = new Map<string, Set<string>>();
  for (const exposure of exposures) {
    const ids = exposedByLesson.get(exposure.lessonId) ?? new Set<string>();
    ids.add(exposure.cardId);
    exposedByLesson.set(exposure.lessonId, ids);
  }
  const objective =
    course.learnFirst === false ? makeObjectiveContext(course, examDateContext) : null;
  for (const node of nodes) {
    if (node.nodeType !== 'lesson' || node.status === 'locked') continue;
    const members = membership.get(node.id) ?? [];
    const exposed = exposedByLesson.get(node.id);
    if (members.length > 0) {
      if (objective) {
        const pool = studyPool(members, course, now, activity, cards, examDateContext);
        const notesOnly =
          pool.length === 0 &&
          course.unlockMode === 'semi-linear' &&
          !members.some((card) => countsForDirectLessonCompletion(card, node.id, reachedLessonIds));
        // A pool containing only secured reviews can finish before serving a card.
        if (!notesOnly && isObjectiveComplete(pool, objective, now)) {
          unavailableLessonIds.add(node.id);
          continue;
        }
      } else if (
        !members.some(
          (card) => isAvailable(card, now) && card.lastReviewed === null && !exposed?.has(card.id),
        )
      ) {
        unavailableLessonIds.add(node.id);
        continue;
      }
    }
    if (node.status !== 'available') continue;
    // Prior-knowledge lessons before the study start enter Catch-up / Assessment
    // practice rather than Simple learn; keep the explicit studyStartLessonId eligible.
    if (earlier.has(node.id) && node.id !== course.studyStartLessonId) continue;
    const date = lessonDates.get(node.id);
    const examDate = isUpcomingExamDate(date, now) ? date : Infinity;
    if (
      Number.isFinite(examDate) &&
      (examDate < (examPriority?.examDate ?? Infinity) ||
        (examDate === examPriority?.examDate && node.id === course.studyStartLessonId))
    )
      examPriority = { examDate, lessonId: node.id };
  }

  // Scheduled reviews cannot be gated by lesson membership or exposure.
  const dueReviewCardIds = new Set(dueReviewPool(cards, course, now).map((card) => card.id));
  const examPractice = examPracticePool(cards, course, examDateContext, now);
  const activeManualNodeKeys = new Set(
    [...practiceByKey.values()]
      .filter((practice) => practice.nodeType === 'practice-manual' && practice.active)
      .map((practice) => practice.nodeKey),
  );
  const completedManualNodeKeys = new Set(
    [...practiceByKey.values()]
      .filter((practice) => practice.nodeType === 'practice-manual' && practice.completed)
      .map((practice) => practice.nodeKey),
  );

  return {
    courseId: course.id,
    hasStudyHistory:
      earlier.size > 0 ||
      exposures.length > 0 ||
      cards.some((card) => card.lastReviewed !== null) ||
      nodes.some((node) => node.nodeType === 'lesson' && node.status === 'completed'),
    studyStartLessonId: course.studyStartLessonId,
    hasStartedCurrentLesson:
      course.studyStartLessonId !== undefined &&
      (exposures.some((exposure) => exposure.lessonId === course.studyStartLessonId) ||
        nodes.some(
          (node) =>
            node.nodeType === 'lesson' &&
            node.id === course.studyStartLessonId &&
            node.status === 'completed',
        ) ||
        membership.get(course.studyStartLessonId)?.some((card) => card.lastReviewed !== null) ===
          true),
    reviewLimitReached: [course.dailyReviewGoal, course.maxReviewsPerDay].some((limit) =>
      Boolean(limit && reviewsToday >= limit),
    ),
    learnFirst: course.learnFirst,
    priorKnowledgeLessonIds: earlier,
    catchUpEligibleCount: catchUpPracticePool(
      cards,
      course,
      lessons,
      links,
      examDateContext,
      reachedLessonIds,
      now,
      earlier,
      true,
      activity,
    ).length,
    catchUpPriorityCount: catchUpPracticePool(
      cards,
      course,
      lessons,
      links,
      examDateContext,
      reachedLessonIds,
      now,
      earlier,
      false,
      activity,
    ).length,
    readiness: buildStudyReadiness({ course, cards, examDateContext, now }),
    archived: course.archived === true,
    nodes,
    unavailableLessonIds,
    practiceByKey,
    activeManualNodeKeys,
    completedManualNodeKeys,
    recurringPracticeEligibleCount: dueReviewCardIds.size,
    examPracticeEligibleCount:
      course.learnFirst === false
        ? studyPool(examPractice, course, now, activity, cards, examDateContext).length
        : examPractice.length,
    examPriority,
    cardCount: cards.length,
    dueReviewCardIds,
    assessmentOptions: assessmentPracticeOptions(assessmentContext, cards, false),
  };
}
