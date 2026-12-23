import { useRef } from 'react';
import type { Note } from '@lacuna/core/db/types';
import { AnnotatedNoteContent } from '../notes/AnnotatedNoteContent';
import { Button } from '../ui/Button';
import { StudyLeaveActions } from './StudyLeave';
import { useUnclaimedFocus } from '../../hooks/useUnclaimedFocus';

interface LessonNotesIntroProps {
  lessonName: string;
  notes: Note[];
  onExit: () => void;
  onContinue: () => void;
  motionMultiplier: number;
}

const SCROLL_KEYS: Partial<Record<string, number>> = {
  ArrowDown: 0.2,
  ArrowUp: -0.2,
  PageDown: 0.85,
  PageUp: -0.85,
};

/** The notes in place of a question, on the page their cards follow on. */
export function LessonNotesIntro({
  lessonName,
  notes,
  onExit,
  onContinue,
  motionMultiplier,
}: LessonNotesIntroProps) {
  const actions = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  useUnclaimedFocus(actions);
  const sorted = [...notes].sort((a, b) => a.orderIndex - b.orderIndex);
  return (
    <>
      <StudyLeaveActions onLeave={onExit} />
      <section
        className="study-note study-reading"
        data-study-main
        aria-label="Notes"
        onKeyDown={(event) => {
          // Continue holds focus, so the reading still has to answer the scrolling keys.
          const step = SCROLL_KEYS[event.key];
          if (!step || !page.current || event.metaKey || event.ctrlKey || event.altKey) return;
          if (event.target instanceof Element && event.target.closest('input, textarea')) return;
          event.preventDefault();
          page.current.scrollBy({
            top: step * page.current.clientHeight,
            behavior: motionMultiplier > 0 ? 'smooth' : 'auto',
          });
        }}
      >
        <div ref={page} className="scroll-edge-fade">
          {sorted.map((note) => (
            <article key={note.id}>
              {/* A lone note usually repeats the title already above it. */}
              {(sorted.length > 1 || note.name !== lessonName) && <h2>{note.name}</h2>}
              <AnnotatedNoteContent note={note} />
            </article>
          ))}
        </div>
        <div ref={actions} className="study-note-actions">
          <Button variant="primary" size="lg" className="w-full max-w-md" onClick={onContinue}>
            Continue
          </Button>
        </div>
      </section>
    </>
  );
}
