import { AppLink } from '../ui/AppLink';

/** In place of the sections of a course that is put away. */
export function ArchivedCourseBadge() {
  return (
    <AppLink
      to="/archived"
      className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-ink-soft"
    >
      Archived courses
    </AppLink>
  );
}

export function ArchivedCourseRestoreNotice() {
  return (
    <p className="mb-4 text-sm text-ink-soft">
      Restore this course from Archived to study or make changes.
    </p>
  );
}
