import type { CourseBar } from '../../state/courseBars';
import type { PathNode, PracticePathNode } from '../../course/path';
import type { CourseAssessment, Lesson } from '@lacuna/core/db/types';
import type { AssessmentPracticeOption } from '../../course/assessmentPractice';
import type { LessonReorderInteraction } from './useLessonPathReorder';
import type { CourseAddKind } from './AddCourseControl';

interface LessonNodeDetail {
  cardCount: number;
  dueCount: number;
}

export interface CourseOverviewProps {
  courseId: string;
  nodes: PathNode[];
  lessonCount: number;
  assessments: CourseAssessment[];
  timeZone?: string;
  authoring: boolean;
  localOrder?: boolean;
  learnerCheckpointIds?: readonly string[];
  archived: boolean;
  announcement: string;
  detailForLesson: (id: string) => LessonNodeDetail;
  /** A lesson's cards, drawn as its bars. */
  barsForLesson?: (id: string) => CourseBar[];
  hue?: string;
  lockHint: (id: string) => string | undefined;
  reorderFor: (id: string) => LessonReorderInteraction;
  onLessonMove: (id: string, delta: -1 | 1) => void;
  practiceProgress: Map<
    string,
    { fraction: number; completed: boolean; assessment?: AssessmentPracticeOption }
  >;
  onLessonOpen: (id: string) => void;
  onLessonCreated: (lesson: Lesson) => void;
  onPracticeOpen: (node: PracticePathNode) => void;
  onPracticeEdit: (node: PracticePathNode) => void;
  onAssessmentOpen: (id: string) => void;
  onAddTest?: () => void;
  onAdd: (kind: Exclude<CourseAddKind, 'lesson'>) => void;
  /** Turns on editing, where the course allows it. */
  onEdit?: () => void;
}
