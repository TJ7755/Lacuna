import { useRef } from 'react';
import type { Note } from '@lacuna/core/db/types';
import { AnnotatedNoteContent } from '../notes/AnnotatedNoteContent';
import { LessonNotesStudyView } from '../notes/LessonNotesStudyView';
import { Button } from '../ui/Button';
import { ArrowRightIcon, CloseIcon } from '../ui/icons';
import { PomodoroTimer } from './PomodoroTimer';
import { StudyLeaveActions } from './StudyLeave';
import { useStudyFrame } from './studyFrameContext';
import { STUDY_COLUMN, STUDY_HEADER_ROW } from './studyHeaderLayout';
import { useUnclaimedFocus } from '../../hooks/useUnclaimedFocus';

interface LessonNotesIntroProps {
  lessonName: string;
  notes: Note[];
  onExit: () => void;
  onContinue: () => void;
  motionMultiplier: number;
}

/** Notes-first lesson entry, kept outside LearnMode's already-large session controller. */
export function LessonNotesIntro(props: LessonNotesIntroProps) {
  return useStudyFrame() ? <FramedNotes {...props} /> : <StandaloneNotes {...props} />;
}

const SCROLL_KEYS: Partial<Record<string, number>> = {
  ArrowDown: 0.2,
  ArrowUp: -0.2,
  PageDown: 0.85,
  PageUp: -0.85,
};

/** The notes in place of a question, on the page their cards follow on. */
function FramedNotes({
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

function StandaloneNotes({ lessonName, notes, onExit, onContinue }: LessonNotesIntroProps) {
  // Starting the session removed the control that held focus; Enter now continues.
  const continueRef = useRef<HTMLDivElement>(null);
  useUnclaimedFocus(continueRef);
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <header className="sticky top-0 z-10 bg-paper pt-[env(safe-area-inset-top)]">
        {/* Exit and the timer bound the same column as the notes, so the page reads as one
            measure; Learn's own header takes over when the first card opens. */}
        <div className={`${STUDY_HEADER_ROW} justify-between gap-3`}>
          {/* The same Exit as the study session it leads into, leading the row. */}
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={onExit}
              className="h-11 shrink-0 px-4 max-md:w-11 max-md:px-0"
            >
              <CloseIcon width={16} height={16} aria-hidden="true" />
              <span className="max-md:sr-only">Exit</span>
            </Button>
            <h1 className="min-w-0 truncate text-sm font-semibold text-ink">{lessonName}</h1>
          </div>
          <div className="hidden shrink-0 min-[340px]:block">
            <PomodoroTimer />
          </div>
        </div>
      </header>
      <main
        className={`${STUDY_COLUMN} flex flex-1 flex-col pt-4 pb-[max(2rem,env(safe-area-inset-bottom))]`}
      >
        <LessonNotesStudyView notes={notes} />
        {/* Continue follows the reading, aligned to its edge like the between-steps actions. */}
        <div ref={continueRef} className="mt-6 flex">
          <Button variant="primary" size="lg" onClick={onContinue}>
            Continue
            <ArrowRightIcon />
          </Button>
        </div>
      </main>
    </div>
  );
}
