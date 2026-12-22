import { useId, useState } from 'react';
import { Select } from '../../components/ui/Select';
import { SettingRow } from './SettingsUi';
import { useToast } from '../../components/ui/Toast';
import { setCourseStudyStartLesson } from '../../db/courseEntry';
import { useLessonOrderData } from '../../state/useLessonOrderData';

export function CourseEntrySection({ courseId }: { courseId: string }) {
  const data = useLessonOrderData(courseId);
  const [saving, setSaving] = useState(false);
  const { notify } = useToast();
  const pickerId = useId();
  const lessons = data?.lessons.filter((lesson) => !lesson.isExtension) ?? [];
  const savedId = data?.course.studyStartLessonId;
  const missing = !!savedId && !lessons.some((lesson) => lesson.id === savedId);

  async function change(value: string) {
    setSaving(true);
    try {
      await setCourseStudyStartLesson(courseId, value || undefined);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Could not change the starting lesson.',
        'negative',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingRow label={<label htmlFor={pickerId}>Start study from</label>}>
      <Select
        id={pickerId}
        className="w-72 max-w-full"
        value={savedId ?? ''}
        disabled={!data || saving || data.course.archived}
        onChange={(event) => void change(event.target.value)}
      >
        <option value="">Beginning of the course</option>
        {missing && <option value={savedId}>Starting lesson removed — using the beginning</option>}
        {lessons.map((lesson) => (
          <option key={lesson.id} value={lesson.id}>
            {lesson.name}
          </option>
        ))}
      </Select>
    </SettingRow>
  );
}
