import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { LIBRARY_ORIGIN } from '../../config/origins';
import { Landing } from '../../pages/Landing';
import type * as motionSpeed from '../../state/motionSpeed';
import { CARDS, PAPER } from './sample';

vi.mock('../../state/motionSpeed', async (original) => ({
  ...(await original<typeof motionSpeed>()),
  speedMultiplier: () => 0,
}));

beforeEach(() => {
  render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>,
  );
});

it('leads to the Library and Gaps', () => {
  const nav = screen.getByRole('navigation', { name: 'Main navigation' });
  expect(within(nav).getByRole('link', { name: 'Library' })).toHaveAttribute(
    'href',
    LIBRARY_ORIGIN,
  );
  expect(screen.getByRole('link', { name: 'Open Gaps' })).toHaveAttribute(
    'href',
    'https://gaps.getlacuna.app',
  );
});

it('lets the keyboard skip to the first section', () => {
  const section = document.getElementById('how-it-works')!;
  const scroll = vi.spyOn(section, 'scrollIntoView');
  fireEvent.click(screen.getByRole('link', { name: 'Skip to Lacuna' }));
  expect(section).toHaveFocus();
  expect(scroll).toHaveBeenCalled();
});

it('studies the sample cards from the keyboard, and learns from the grades', async () => {
  const study = await screen.findByRole('group', { name: 'Try some cards' });
  const [question, answer] = CARDS[0]!;
  expect(within(study).getByRole('heading', { name: question })).toBeInTheDocument();
  expect(within(study).queryByText(answer)).toBeNull();
  // A grade means nothing until the answer has been seen.
  fireEvent.keyDown(study, { key: '3' });
  for (const [question, answer] of CARDS) {
    expect(await within(study).findByRole('heading', { name: question })).toBeInTheDocument();
    fireEvent.keyDown(study, { key: ' ' });
    expect(within(study).getByText(answer)).toBeInTheDocument();
    fireEvent.keyDown(study, { key: '4' });
  }
  expect(await within(study).findByText('That’s everything due today')).toBeInTheDocument();
});

it('asks for more cards a day when the exam is sooner', () => {
  const daily = () => Number(/About (\d+) cards? a day/.exec(document.body.textContent)![1]);
  const date = screen.getByRole('slider', { name: 'Exam date' });
  const before = daily();
  fireEvent.change(date, { target: { value: '10' } });
  expect(date).toHaveAttribute('aria-valuetext', expect.stringMatching(/, 10 days away$/));
  expect(daily()).toBeGreaterThan(before);
});

it('marks the sample answer, and lets any mark be changed', async () => {
  const demo = await screen.findByRole('group', { name: 'Try an exam question' });
  const { points } = PAPER[0]!;
  vi.useFakeTimers();
  try {
    fireEvent.click(within(demo).getByRole('button', { name: 'Submit' }));
    points.forEach(() => act(() => void vi.advanceTimersByTime(1000)));
  } finally {
    vi.useRealTimers();
  }
  const score = () => Number(/^(\d+) of/.exec(within(demo).getByRole('status').textContent)![1]);
  const before = score();
  fireEvent.click(within(demo).getAllByRole('button', { pressed: true })[0]!);
  expect(score()).toBe(before - 1);
});
