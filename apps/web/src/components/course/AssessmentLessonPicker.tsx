import { useState } from 'react';
import type { Lesson } from '@lacuna/core/db/types';
import { Button } from '../ui/Button';
import { SearchIcon } from '../ui/icons';
import { TickRow } from './TickRow';
import './courseRows.css';

/** Lessons keep the course's order; searching never changes which are chosen. */
export function AssessmentLessonPicker({
  lessons,
  lessonIds,
  onChange,
}: {
  lessons: readonly Lesson[];
  lessonIds: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const [query, setQuery] = useState('');
  const selected = new Set(lessonIds);
  const normalised = query.trim().toLocaleLowerCase();
  const shown = lessons
    .map((lesson, index) => ({ lesson, number: index + 1 }))
    .filter(({ lesson, number }) =>
      `${number} ${lesson.name}`.toLocaleLowerCase().includes(normalised),
    );
  const all = shown.length > 0 && shown.every(({ lesson }) => selected.has(lesson.id));

  function toggleShown() {
    const ids = shown.map(({ lesson }) => lesson.id);
    onChange(
      all ? lessonIds.filter((id) => !ids.includes(id)) : [...new Set([...lessonIds, ...ids])],
    );
  }

  return (
    <section className="tick-list" aria-label="Covered lessons">
      <div className="tick-list-head">
        <label className="course-find">
          <SearchIcon width={18} height={18} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search lessons"
            placeholder="Search lessons"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <Button variant="ghost" size="sm" disabled={!shown.length} onClick={toggleShown}>
          {all ? 'Clear' : normalised ? 'Select shown' : 'Select all'}
        </Button>
      </div>
      <div className="tick-list-scroll">
        {shown.map(({ lesson, number }) => (
          <TickRow
            key={lesson.id}
            label={lesson.name}
            checked={selected.has(lesson.id)}
            onChange={() =>
              onChange(
                selected.has(lesson.id)
                  ? lessonIds.filter((id) => id !== lesson.id)
                  : [...lessonIds, lesson.id],
              )
            }
          >
            <span className="tick-number" aria-hidden="true">
              {number}
            </span>
            {lesson.name}
          </TickRow>
        ))}
        {!shown.length && (
          <p className="tick-list-empty">{lessons.length ? 'No matches' : 'No lessons yet'}</p>
        )}
      </div>
    </section>
  );
}
