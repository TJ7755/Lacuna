import 'fake-indexeddb/auto';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createCard, createCourse, createLesson } from '../db/repository';
import { db } from '../db/schema';
import { ThemeProvider } from '../state/ThemeContext';
import { ToastProvider } from '../components/ui/Toast';
import { LessonPractice } from './LessonPractice';

vi.mock('motion/mini', () => ({ animate: vi.fn(() => ({ stop: vi.fn() })) }));

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
  localStorage.clear();
});

describe('study actions during the retained grading pause', () => {
  it('cancels an uncommitted grade when opening the editor', async () => {
    const course = await createCourse('Keyboard regression', { learnFirst: false });
    const courseLesson = await createLesson(course.id, 'Lesson');
    await createCard(courseLesson.id, 'front_back', 'First question', 'First answer');
    await createCard(courseLesson.id, 'front_back', 'Second question', 'Second answer');
    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[`/course/${course.id}/learn`]}>
            <Routes>
              <Route path="/course/:courseId/learn" element={<LessonPractice />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>,
    );
    const reveal = await screen.findByText(/^show answer$/i, { selector: 'button' });
    fireEvent.click(reveal);
    const yes = await screen.findByRole('button', { name: 'Yes' });
    yes.focus();
    fireEvent.click(yes);
    fireEvent.keyDown(window, { key: 'e' });
    await screen.findByRole('textbox', { name: 'Front' });
    await act(async () => new Promise((resolve) => setTimeout(resolve, 650)));
    expect(await db.reviewHistory.count()).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.getByRole('region', { name: 'Study card' })).toHaveFocus());
  });
});
