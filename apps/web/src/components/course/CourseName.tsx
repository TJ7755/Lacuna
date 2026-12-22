import type { Course } from '@lacuna/core/db/types';
import { canEditLessons } from '../../course/lessonViewMode';
import { EditableName } from '../ui/EditableName';

/** A course's name at the head of its pages, renamed where it stands. */
export function CourseName({
  course,
  as,
}: {
  course?: Pick<Course, 'id' | 'name' | 'archived' | 'distributedCopy'> | null;
  as?: 'h1' | 'p';
}) {
  return (
    <EditableName
      key={course?.id}
      as={as}
      name={course?.name ?? '\u00a0'}
      label="Course name"
      onRename={
        course && !course.archived && canEditLessons(course)
          ? (name) =>
              import('../../db/courseRepository').then(({ updateCourse }) =>
                updateCourse(course.id, { name }),
              )
          : undefined
      }
    />
  );
}
