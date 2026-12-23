import { useState } from 'react';
import { useCourses, useLessons } from '../../state/useCourseData';
import type { CardImportDestination } from '../../db/cardImport';
import type { CourseSchedulingMode } from '@lacuna/core/db/types';
import { DeferredDateField } from '../course/CourseStudyTarget';
import '../editor/editor.css';
import { defaultExamDate, getLocalTimeZone } from '../../utils/datetime';
import { canEditLessons } from '../../course/lessonViewMode';
import { Select } from '../ui/Select';
import { Toggle } from '../ui/Toggle';
import { chosenStudyTarget } from '../../onboarding/onboardingState';

export function useImportDestination() {
  const [courseId, setCourseId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<CourseSchedulingMode>(
    () => chosenStudyTarget()?.mode ?? 'steady',
  );
  const [examDate, setExamDate] = useState(
    () => chosenStudyTarget()?.examDate ?? defaultExamDate(),
  );
  const [validDate, setValidDate] = useState(true);
  // Onboarding has just asked about the exam, so a new course takes that answer as it is.
  const [targetChosen] = useState(() => chosenStudyTarget() !== null);
  const [timeZone] = useState(getLocalTimeZone);
  const courses = useCourses();
  const lessons = useLessons(courseId || undefined);
  const courseExists = courses?.some(
    (course) => course.id === courseId && !course.archived && canEditLessons(course),
  );
  const lessonExists = lessons?.some((lesson) => lesson.id === lessonId);
  const destination: CardImportDestination | null = courseId
    ? !courseExists
      ? null
      : lessonId
        ? lessonExists
          ? { kind: 'existing', schedulingUnitId: lessonId }
          : null
        : title.trim()
          ? { kind: 'lesson', title, courseId }
          : null
    : title.trim() && (mode !== 'exam' || (validDate && Number.isFinite(examDate)))
      ? {
          kind: 'course',
          title,
          options:
            mode === 'exam'
              ? { schedulingMode: mode, examDate, timeZone }
              : { schedulingMode: mode },
        }
      : null;
  return {
    courseId,
    setCourseId,
    lessonId,
    setLessonId,
    title,
    setTitle,
    mode,
    targetChosen,
    setMode,
    examDate,
    setExamDate,
    setValidDate,
    timeZone,
    courses,
    lessons,
    destination,
  };
}

export function ImportDestination({ draft }: { draft: ReturnType<typeof useImportDestination> }) {
  const exam = draft.mode === 'exam';
  return (
    <div className="import-destination sheet">
      <div className="sheet-settings">
        <label>
          <span>Import into</span>
          <Select
            value={draft.courseId}
            onChange={(event) => {
              draft.setCourseId(event.target.value);
              draft.setLessonId('');
            }}
          >
            <option value="">New course</option>
            {draft.courses
              ?.filter((course) => !course.archived && canEditLessons(course))
              .map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name}
                </option>
              ))}
          </Select>
        </label>
        {draft.courseId && (
          <label>
            <span>Lesson</span>
            <Select
              value={draft.lessonId}
              onChange={(event) => draft.setLessonId(event.target.value)}
            >
              <option value="">New lesson</option>
              {draft.lessons?.map((lesson) => (
                <option key={lesson.id} value={lesson.id}>
                  {lesson.name}
                </option>
              ))}
            </Select>
          </label>
        )}
        {!draft.lessonId && (
          <label>
            <span>{draft.courseId ? 'Lesson title' : 'Course title'}</span>
            <input
              data-import-destination-title=""
              placeholder={draft.courseId ? 'Name this lesson' : 'Name this course'}
              value={draft.title}
              onChange={(event) => draft.setTitle(event.target.value)}
            />
          </label>
        )}
        {!draft.courseId && !draft.targetChosen && (
          <div data-toggle="">
            <span>Exam date</span>
            <Toggle
              ariaLabel="Exam date"
              checked={exam}
              onChange={(on) => draft.setMode(on ? 'exam' : 'steady')}
            />
          </div>
        )}
        {!draft.courseId && !draft.targetChosen && exam && (
          <div>
            <div className="import-destination-date">
              <DeferredDateField
                value={draft.examDate}
                onChange={draft.setExamDate}
                onValidityChange={draft.setValidDate}
                timeZone={draft.timeZone}
                label="Exam date and time"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
