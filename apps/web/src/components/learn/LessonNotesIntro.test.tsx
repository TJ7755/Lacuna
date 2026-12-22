import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LessonNotesIntro } from './LessonNotesIntro';
import { StudyFrameContext, type StudyFrameControls } from './studyFrameContext';

vi.mock('./PomodoroTimer', () => ({ PomodoroTimer: () => null }));
vi.mock('../notes/LessonNotesStudyView', () => ({
  LessonNotesStudyView: () => <h2>Notes</h2>,
}));

describe('LessonNotesIntro', () => {
  it('focuses Continue so the keyboard can carry on into the cards', () => {
    render(
      <LessonNotesIntro
        lessonName="Immunity"
        notes={[]}
        onExit={vi.fn()}
        onContinue={vi.fn()}
        motionMultiplier={0}
      />,
    );

    expect(screen.getByRole('button', { name: 'Continue' })).toHaveFocus();
  });

  it('scrolls the notes from the keyboard inside the Study page', () => {
    const frame: StudyFrameControls = {
      courseId: 'course',
      started: true,
      start: vi.fn(),
      actions: null,
      leaveLabel: 'Courses',
      predict: vi.fn(),
      show: vi.fn(),
      setBare: vi.fn(),
    };
    render(
      <StudyFrameContext value={frame}>
        <LessonNotesIntro
          lessonName="Immunity"
          notes={[]}
          onExit={vi.fn()}
          onContinue={vi.fn()}
          motionMultiplier={0}
        />
      </StudyFrameContext>,
    );
    const page = screen.getByRole('region', { name: 'Notes' }).firstElementChild!;
    const scrollBy = vi.fn();
    Object.assign(page, { scrollBy });

    const button = screen.getByRole('button', { name: 'Continue' });
    expect(button).toHaveFocus();
    fireEvent.keyDown(button, { key: 'PageDown' });

    expect(scrollBy).toHaveBeenCalledOnce();
  });
});
