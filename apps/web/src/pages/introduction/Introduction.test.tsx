import 'fake-indexeddb/auto';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { markOnboardingPending, onboardingPending } from '../../onboarding/onboardingState';
import { Introduction } from './Introduction';

vi.mock('../../state/motionSpeed', () => ({
  useMotionSpeed: () => ['none'],
  speedMultiplier: () => 0,
}));

const bars = () => [...document.querySelectorAll<HTMLElement>('.card-strip i')];
const done = () => bars().filter((bar) => bar.dataset.state === 'done').length;
const press = (key: string, code = key) => act(() => void fireEvent.keyDown(window, { key, code }));

function open() {
  render(
    <MemoryRouter initialEntries={['/start']}>
      <Routes>
        <Route path="/start" element={<Introduction />} />
        <Route path="/" element={<p>Home</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  markOnboardingPending();
});

it('teaches the bars with five cards, then opens Home', async () => {
  open();
  expect(screen.getByRole('heading', { name: 'How Lacuna works' })).toBeInTheDocument();
  expect(bars()).toHaveLength(5);
  expect(screen.getByText('Press Space or click below to see the answer.')).toBeInTheDocument();
  press(' ', 'Space');
  expect(screen.getByText('Did you remember it? Press Y or N.')).toBeInTheDocument();
  press('y');
  expect(done()).toBe(1);

  // The rest sink as the second answer explains why.
  expect(bars()[1].style.transform).toBe('scaleY(0.350)');
  press(' ', 'Space');
  expect(bars()[1].style.transform).toBe('scaleY(0.250)');
  press('y');
  press(' ', 'Space');
  press('y');

  press(' ', 'Space');
  expect(await screen.findByText(/^No\. That card comes back sooner/)).toBeInTheDocument();
  press('y');

  const field = screen.getByRole('textbox', { name: 'Your answer' });
  fireEvent.change(field, { target: { value: 'a flashcard' } });
  fireEvent.keyDown(field, { key: 'Enter' });
  const add = await screen.findByRole('button', { name: 'Add a course' }, { timeout: 3000 });
  expect(done()).toBe(5);
  fireEvent.click(add);
  expect(await screen.findByText('Home')).toBeInTheDocument();
  expect(onboardingPending()).toBe(false);
});

it('brings a forgotten card back, and takes an answer back with Undo', () => {
  open();
  press(' ', 'Space');
  press('n');
  expect(done()).toBe(0);
  expect(screen.getByText(/became the first bar/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByText('How long does sunlight take to reach Earth?')).toBeInTheDocument();
  expect(screen.getByText('About 8 minutes.')).toBeInTheDocument();
});

it('uses the four grades when the learner has chosen them', async () => {
  localStorage.setItem('lacuna.gradingMode', 'manual');
  open();
  press(' ', 'Space');
  expect(screen.getByText('Choose a grade or press 1 to 4.')).toBeInTheDocument();
  for (let card = 0; card < 3; card++) {
    press('3');
    press(' ', 'Space');
  }
  expect(await screen.findByText(/^Again\. That card comes back sooner/)).toBeInTheDocument();
});

it('leaves a different typed answer for the learner to grade', async () => {
  open();
  for (let card = 0; card < 4; card++) {
    press(' ', 'Space');
    press('y');
  }
  const field = screen.getByRole('textbox', { name: 'Your answer' });
  fireEvent.change(field, { target: { value: 'one lesson' } });
  fireEvent.keyDown(field, { key: 'Enter' });
  expect(await screen.findByRole('button', { name: 'Yes' })).toBeInTheDocument();
  expect(done()).toBe(4);
});

it('can be skipped', async () => {
  open();
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  await waitFor(() => expect(screen.getByText('Home')).toBeInTheDocument());
  expect(onboardingPending()).toBe(false);
});
