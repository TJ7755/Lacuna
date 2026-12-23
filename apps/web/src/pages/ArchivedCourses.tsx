import { useLayoutEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLink as Link } from '../components/ui/AppLink';
import { updateCourse } from '../db/courseRepository';
import { useCourses } from '../state/useCourseData';
import { Button } from '../components/ui/Button';
import { buttonClassName } from '../components/ui/buttonStyles';
import { useToast } from '../components/ui/Toast';
import {
  markFinalExamHandled,
  readHandledFinalExam,
  restoreHandledFinalExam,
} from '../state/finalExamLifecycle';
import '../components/course/coursePage.css';
import '../components/course/courseRows.css';

export function ArchivedCourses() {
  const courses = useCourses();
  const { notify } = useToast();
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  const restoreButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const focusReturn = useRef<{
    courseId: string;
    index: number;
    trigger: HTMLButtonElement;
  } | null>(null);
  const archived = useMemo(
    () => courses?.filter((course) => course.archived).sort((a, b) => a.name.localeCompare(b.name)),
    [courses],
  );

  useLayoutEffect(() => {
    const pending = focusReturn.current;
    if (!pending || !archived || archived.some((course) => course.id === pending.courseId)) return;
    focusReturn.current = null;
    // An async restore must not steal focus from another action chosen meanwhile.
    const active = document.activeElement;
    if (active !== pending.trigger && active !== document.body && active !== null) return;
    const next = archived[Math.min(pending.index, archived.length - 1)];
    const target = next ? restoreButtons.current[next.id] : heading.current;
    target?.focus({ preventScroll: true });
  }, [archived]);

  return (
    <div className="course-column course-body">
      <header className="course-head">
        <h1 ref={heading} tabIndex={-1} className="focus-visible:shadow-none">
          Archived
        </h1>
      </header>
      {archived === undefined ? null : archived.length === 0 ? (
        <>
          <h2 className="course-empty pb-3!">No archived courses</h2>
          <p className="text-lg text-ink-soft">Courses you archive from Today wait here.</p>
          <Link to="/" className={`${buttonClassName('secondary')} mt-5 self-start`}>
            Back to Today
          </Link>
        </>
      ) : (
        <ul className="course-rows pb-10">
          {archived.map((course, index) => (
            <li key={course.id}>
              <Link
                to={`/course/${course.id}`}
                aria-label={`Open ${course.name}`}
                className="course-row"
                data-action
              >
                <span className="course-row-name">
                  <span>{course.name}</span>
                </span>
              </Link>
              <Button
                ref={(button) => {
                  restoreButtons.current[course.id] = button;
                }}
                variant="ghost"
                size="sm"
                className="course-row-action"
                aria-label={`Unarchive ${course.name}`}
                onClick={(event) => {
                  focusReturn.current = {
                    courseId: course.id,
                    index,
                    trigger: event.currentTarget,
                  };
                  const previousHandledExam = readHandledFinalExam(course.id);
                  const passedFinalExam =
                    course.examDate !== undefined && course.examDate < Date.now();
                  if (passedFinalExam) markFinalExamHandled(course.id, course.examDate!);
                  void updateCourse(course.id, { archived: false })
                    // An action rather than a jump, so focus stays with the next restore.
                    .then(() =>
                      notify(`${course.name} restored`, 'positive', {
                        actionLabel: 'Open',
                        onAction: () => void navigate(`/course/${course.id}`),
                      }),
                    )
                    .catch(() => {
                      if (focusReturn.current?.courseId === course.id) focusReturn.current = null;
                      if (passedFinalExam) {
                        restoreHandledFinalExam(course.id, previousHandledExam);
                      }
                      notify(`Could not restore ${course.name}`, 'negative');
                    });
                }}
              >
                Unarchive
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
