// Shared course-level tab navigation — Study, Lessons, Questions, Cards, Progress, Settings —
// rendered on every course surface so any section is one click from any
// other. Active tab is derived from the current route rather than passed in,
// so it never drifts out of sync with the URL.

import { useLocation } from 'react-router-dom';
import { SettingsIcon } from '../ui/icons';
import { COURSE_SECTIONS, isCourseSectionCurrent } from './courseSections';
import { SlidingTabs } from './SlidingTabs';

export function CourseTabs({ courseId }: { courseId: string }) {
  const { pathname } = useLocation();
  return (
    <SlidingTabs
      label="Course sections"
      tabs={COURSE_SECTIONS.map(({ label, suffix }) => ({
        label,
        to: `/course/${courseId}${suffix}`,
        icon:
          suffix === '/settings' ? (
            <SettingsIcon width={18} height={18} aria-hidden="true" />
          ) : undefined,
      }))}
      activeIndex={COURSE_SECTIONS.findIndex(({ suffix }) =>
        isCourseSectionCurrent(pathname, courseId, suffix),
      )}
    />
  );
}
