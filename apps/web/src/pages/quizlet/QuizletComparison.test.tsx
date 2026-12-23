import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('../../state/motionSpeed', () => ({
  useMotionSpeed: () => ['normal'],
  speedMultiplier: () => 0,
}));
// The drawing needs a real canvas; the browser tests cover it.
vi.mock('../../components/landing/flight', () => ({ useFlight: () => ({ current: null }) }));
import { QuizletComparison } from './QuizletComparison';

beforeEach(() => {
  render(<QuizletComparison />);
});

it('forecasts for the chosen exam date', () => {
  const graph = screen.getByRole('img', { name: /Predicted recall/ });
  const before = graph.getAttribute('aria-label');
  fireEvent.click(screen.getByRole('radio', { name: '7 days' }));
  expect(graph.getAttribute('aria-label')).toMatch(/in 7 days/);
  expect(graph.getAttribute('aria-label')).not.toBe(before);
});

it('reads pasted cards and leaves arrow keys to the input', () => {
  const region = document.getElementById('switch')!;
  const input = within(region).getByRole('textbox');
  const value = 'Mitosis\tCell division\nOsmosis\tMovement of water';
  fireEvent.change(input, { target: { value } });
  expect(within(region).getByRole('status')).toHaveTextContent('2 cards');
  expect(within(region).getByText('Cell division')).toBeInTheDocument();
  input.focus();
  fireEvent.keyDown(input, { key: 'ArrowRight' });
  expect(input).toHaveFocus();
  expect(input).toHaveValue(value);
  fireEvent.change(input, { target: { value: '' } });
  expect(within(region).getByRole('status')).toHaveTextContent('0 cards');
});

it('uses the real study card', async () => {
  const practice = document.getElementById('practice')!;
  const reveal = within(practice).getAllByRole('button', { name: 'Show answer' });
  fireEvent.click(reveal.find((button) => button.tagName === 'BUTTON')!);
  expect(await within(practice).findByRole('button', { name: 'Hide answer' })).toBeInTheDocument();
  expect(practice.querySelector('[data-study-face="back"]')).toHaveTextContent(
    'biological catalyst',
  );
  fireEvent.click(within(practice).getByRole('button', { name: 'Cloze' }));
  expect(practice.querySelector('[data-study-face="front"]')).toHaveTextContent('[...]');
});

it('puts scheduling first in the table, keeps its sources and filters it', () => {
  const table = screen.getByRole('table', { name: 'Lacuna and Quizlet feature comparison' });
  const first = within(table).getAllByRole('rowheader')[0]!;
  expect(first).toHaveTextContent('Study direction');
  fireEvent.click(within(first).getByRole('button'));
  expect(within(table).getByRole('link', { name: 'Quizlet source' })).toHaveAttribute(
    'href',
    expect.stringContaining('Studying-with-Learn'),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Switching' }));
  expect(within(table).getByText('Bringing your sets')).toBeInTheDocument();
  expect(within(table).queryByText('Study direction')).not.toBeInTheDocument();
});

it('switches the teacher example there and back', async () => {
  const teachers = document.querySelector<HTMLElement>('[aria-labelledby="compare-teachers"]')!;
  const panel = teachers.querySelector('[aria-live="polite"]')!;
  const before = panel.textContent!;
  const updates = within(teachers).getByRole('button', { name: 'Course updates' });
  fireEvent.click(updates);
  expect(updates).toHaveAttribute('aria-pressed', 'true');
  await waitFor(() => expect(panel).not.toHaveTextContent(before));
  fireEvent.click(within(teachers).getByRole('button', { name: 'First share' }));
  await waitFor(() => expect(panel).toHaveTextContent(before));
  expect(teachers.querySelector('a[href="/#/share"]')).toBeInTheDocument();
  expect(screen.getAllByRole('link', { name: 'Open Lacuna' })[0]).toHaveAttribute('href', '/#/');
});
