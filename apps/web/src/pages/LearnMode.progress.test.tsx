import 'fake-indexeddb/auto';
import {
  answerYes,
  answerNo,
  continueFromNotes,
  findStudyFaceText,
  queryStudyFaceText,
  resetLearnModeFixtures,
} from './LearnMode.testFixtures';
import { LessonPractice } from './LessonPractice';
import { describe, expect, it, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { db } from '../db/schema';
import { createCard, createCourse, createLesson, createLessonCard } from '../db/repository';
import { ToastProvider } from '../components/ui/Toast';
import { ThemeProvider } from '../state/ThemeContext';
import { AccentProvider } from '../state/AccentContext';
describe('LearnMode progress', () => {
  beforeEach(resetLearnModeFixtures);

  it('raises a card on the strip only once it is recalled', async () => {
    const course = await createCourse('Computing');
    const lesson = await createLesson(course.id, 'Rendering');
    await createLessonCard(course.id, lesson.id, 'front_back', 'Question one', 'Answer one');
    await createLessonCard(course.id, lesson.id, 'front_back', 'Question two', 'Answer two');

    render(
      <ThemeProvider>
        <AccentProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={[`/lesson/${lesson.id}/learn?mode=simple`]}>
              <Routes>
                <Route path="/lesson/:lessonId/learn" element={<LessonPractice />} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </AccentProvider>
      </ThemeProvider>,
    );

    await continueFromNotes();
    const bars = (state: string) =>
      [...document.querySelectorAll<HTMLElement>(`.study-chart [data-state="${state}"]`)].map(
        (bar) => bar.style.transform,
      );
    await waitFor(() => expect(bars('due')).toEqual(['scaleY(0.200)', 'scaleY(0.200)']));

    const missed = (await findStudyFaceText(/^Question/)).textContent!;
    await answerNo();
    await findStudyFaceText(missed === 'Question one' ? 'Question two' : 'Question one');
    expect(bars('due')).toEqual(['scaleY(0.200)', 'scaleY(0.200)']);

    await answerYes();
    await waitFor(() => {
      expect(bars('due')).toEqual(['scaleY(0.200)']);
      expect(bars('done')).toEqual(['scaleY(1.000)']);
    });
  });

  it('shows the predicted recall in a course objective session', async () => {
    const now = Date.now();
    const deck = await createCourse('Objective deck', { learnFirst: false });
    const deckLesson = await createLesson(deck.id, 'Lesson');
    await db.schedulingUnits.update(deck.id, { examDate: now + 7 * 24 * 60 * 60 * 1000 });
    const card = await createCard(deckLesson.id, 'front_back', 'Objective question', 'Answer');
    await db.cards.update(card.id, {
      stability: 2,
      stabilityFast: 2,
      difficulty: 5,
      lastReviewed: now - 24 * 60 * 60 * 1000,
      reps: 1,
      state: 2,
      due: now - 1,
    });
    render(
      <ThemeProvider>
        <AccentProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={[`/course/${deck.id}/learn`]}>
              <Routes>
                <Route path="/course/:courseId/learn" element={<LessonPractice />} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </AccentProvider>
      </ThemeProvider>,
    );

    // The recall forecast lives in the card actions menu.
    fireEvent.click(await screen.findByRole('button', { name: 'Card actions' }));
    const forecast = screen.getByText(/^\d+% forecast recall at the exam$/);
    const percentage = Number.parseInt(forecast.textContent!, 10);
    expect(percentage).toBeGreaterThan(0);
    expect(percentage).toBeLessThan(100);
    expect(screen.queryByLabelText('Card progress')).not.toBeInTheDocument();
  });

  it('offers Undo after an ordinary button answer and reverses that review', async () => {
    const deck = await createCourse('Undo controls', { learnFirst: false });
    const deckLesson = await createLesson(deck.id, 'Lesson');
    await createCard(deckLesson.id, 'front_back', 'First undo question', 'Answer');
    await createCard(deckLesson.id, 'front_back', 'Second undo question', 'Answer');

    render(
      <ThemeProvider>
        <AccentProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={[`/course/${deck.id}/learn`]}>
              <Routes>
                <Route path="/course/:courseId/learn" element={<LessonPractice />} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </AccentProvider>
      </ThemeProvider>,
    );

    const firstQuestion = (await findStudyFaceText(/undo question/i)).textContent;
    await answerYes();
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));

    await waitFor(async () => expect(await db.reviewHistory.count()).toBe(0));
    expect(await findStudyFaceText(firstQuestion ?? '')).toBeInTheDocument();
  });

  it('does not offer Undo after the answer has finished the session', async () => {
    const deck = await createCourse('Terminal answer', { learnFirst: false });
    const deckLesson = await createLesson(deck.id, 'Lesson');
    await createCard(deckLesson.id, 'front_back', 'Only question', 'Answer');

    render(
      <ThemeProvider>
        <AccentProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={[`/course/${deck.id}/learn`]}>
              <Routes>
                <Route path="/course/:courseId/learn" element={<LessonPractice />} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </AccentProvider>
      </ThemeProvider>,
    );

    await findStudyFaceText('Only question');
    await answerYes();

    expect(
      await screen.findByRole('heading', {
        name: 'Practice complete',
      }),
    ).toBeInTheDocument();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    expect(await db.reviewHistory.count()).toBe(1);
  });

  it('does not create rigid progress slots from unavailable cards outside Simple mode', async () => {
    const now = Date.now();
    const deck = await createCourse('Eligibility deck', { learnFirst: false });
    const deckLesson = await createLesson(deck.id, 'Lesson');
    await db.schedulingUnits.update(deck.id, { examDate: now + 7 * 24 * 60 * 60 * 1000 });
    const available = await createCard(deckLesson.id, 'front_back', 'Available question', 'Answer');
    const suspended = await createCard(deckLesson.id, 'front_back', 'Suspended question', 'Answer');
    await db.cards.update(available.id, {
      stability: 2,
      stabilityFast: 2,
      difficulty: 5,
      lastReviewed: now - 24 * 60 * 60 * 1000,
      reps: 1,
      state: 2,
      due: now - 1,
    });
    await db.cards.update(suspended.id, { suspended: true });

    render(
      <ThemeProvider>
        <AccentProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={[`/course/${deck.id}/learn`]}>
              <Routes>
                <Route path="/course/:courseId/learn" element={<LessonPractice />} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </AccentProvider>
      </ThemeProvider>,
    );

    expect(await findStudyFaceText('Available question')).toBeInTheDocument();
    expect(queryStudyFaceText('Suspended question')).toBeUndefined();
    expect(screen.queryByLabelText('Card progress')).not.toBeInTheDocument();
    expect(document.querySelectorAll('[data-session-card-status]')).toHaveLength(0);
  });

  it('uses the filtered card pool for scheduler-driven sessions', async () => {
    const now = Date.now();
    const deck = await createCourse('Filtered deck', { learnFirst: false });
    const deckLesson = await createLesson(deck.id, 'Lesson');
    await db.schedulingUnits.update(deck.id, { examDate: now + 7 * 24 * 60 * 60 * 1000 });
    const flagged = await createCard(deckLesson.id, 'front_back', 'Flagged question', 'Answer');
    const unflagged = await createCard(deckLesson.id, 'front_back', 'Unflagged question', 'Answer');
    const reviewState = {
      stability: 2,
      stabilityFast: 2,
      difficulty: 5,
      lastReviewed: now - 24 * 60 * 60 * 1000,
      reps: 1,
      state: 2 as const,
      due: now - 1,
    };
    await db.cards.update(flagged.id, { ...reviewState, flagged: true });
    await db.cards.update(unflagged.id, reviewState);

    render(
      <ThemeProvider>
        <AccentProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={[`/course/${deck.id}/learn?filter=flagged`]}>
              <Routes>
                <Route path="/course/:courseId/learn" element={<LessonPractice />} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </AccentProvider>
      </ThemeProvider>,
    );

    expect(await findStudyFaceText('Flagged question')).toBeInTheDocument();
    expect(queryStudyFaceText('Unflagged question')).toBeUndefined();
    expect(screen.queryByLabelText('Card progress')).not.toBeInTheDocument();
  });

  it('does not report a suspended-only filtered pool as completed', async () => {
    const deck = await createCourse('Suspended deck', { learnFirst: false });
    const deckLesson = await createLesson(deck.id, 'Lesson');
    const suspended = await createCard(deckLesson.id, 'front_back', 'Suspended question', 'Answer');
    await db.cards.update(suspended.id, { suspended: true });

    render(
      <ThemeProvider>
        <AccentProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={[`/course/${deck.id}/learn?filter=suspended`]}>
              <Routes>
                <Route path="/course/:courseId/learn" element={<LessonPractice />} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </AccentProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByText('Showing only suspended cards')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Practice complete' })).not.toBeInTheDocument();
    expect(screen.queryByText('Suspended question')).not.toBeInTheDocument();
  });

  it.each(['Bury until tomorrow', 'Suspend card'])(
    'does not reach the goal or unlock the next lesson when the final card is removed with %s',
    async (actionLabel) => {
      const course = await createCourse('Removal course', { unlockMode: 'semi-linear' });
      const lesson = await createLesson(course.id, 'Current lesson');
      const nextLesson = await createLesson(course.id, 'Locked lesson');
      await createLessonCard(course.id, lesson.id, 'front_back', 'Only question', 'Answer');

      render(
        <ThemeProvider>
          <AccentProvider>
            <ToastProvider>
              <MemoryRouter initialEntries={[`/lesson/${lesson.id}/learn`]}>
                <Routes>
                  <Route path="/lesson/:lessonId/learn" element={<LessonPractice />} />
                </Routes>
              </MemoryRouter>
            </ToastProvider>
          </AccentProvider>
        </ThemeProvider>,
      );

      await continueFromNotes();
      fireEvent.click(await screen.findByRole('button', { name: 'Card actions' }));
      fireEvent.click(await screen.findByRole('button', { name: actionLabel }));

      expect(
        await screen.findByRole('heading', { name: 'No cards to practise' }),
      ).toBeInTheDocument();
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect((await db.lessons.get(nextLesson.id))?.unlockedAt).toBeUndefined();
    },
  );

  it('reports every answer right after every Simple card is learned', async () => {
    const course = await createCourse('Complete course');
    const lesson = await createLesson(course.id, 'Complete lesson');
    await createLessonCard(course.id, lesson.id, 'front_back', 'Final question', 'Final answer');

    render(
      <ThemeProvider>
        <AccentProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={[`/lesson/${lesson.id}/learn?mode=simple`]}>
              <Routes>
                <Route path="/lesson/:lessonId/learn" element={<LessonPractice />} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </AccentProvider>
      </ThemeProvider>,
    );

    await continueFromNotes();
    await answerYes();

    expect(await screen.findByText('Practice complete')).toBeInTheDocument();
    expect(screen.getByText('1 of 1 right')).toBeInTheDocument();
  });
});
