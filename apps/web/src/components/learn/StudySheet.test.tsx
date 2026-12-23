import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type * as ReactRouterDom from 'react-router-dom';
import { StudySheet } from './StudySheet';

const navigate = vi.fn();
let flow: unknown;

vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual<typeof ReactRouterDom>('react-router-dom')),
  useNavigate: () => navigate,
}));
vi.mock('../../state/useLessonOrderData', () => ({
  useLessonOrderData: () => ({ lessons: [{ id: 'l1', name: 'Atomic structure' }] }),
}));
vi.mock('../../state/useCourseStudyFlow', () => ({ useCourseStudyFlow: () => flow }));
vi.mock('../../state/motionSpeed', () => ({
  useMotionSpeed: () => ['fast', vi.fn()],
  speedMultiplier: () => 0,
}));

const plan = (snapshot: object = {}, step: object = { kind: 'lesson', lessonId: 'l1' }) => ({
  snapshot: { recurringPracticeEligibleCount: 0, ...snapshot },
  decision: { kind: 'step', step },
});

function open() {
  const onClose = vi.fn();
  const anchor = document.createElement('button');
  anchor.dataset.testAnchor = '';
  anchor.textContent = 'Study';
  document.body.append(anchor);
  const view = render(
    <MemoryRouter>
      <StudySheet courseId="chem" anchor={anchor} onClose={onClose} />
    </MemoryRouter>,
  );
  return { ...view, anchor, onClose };
}

beforeEach(() => {
  navigate.mockClear();
  flow = plan();
});
afterEach(() => document.querySelector('[data-test-anchor]')?.remove());

it.each([
  [{ catchUpEligibleCount: 2 }, 'Review earlier material', '/course/chem/study?review=earlier'],
  [{ examPracticeEligibleCount: 4 }, 'Practise for exam', '/course/chem/study?review=exam'],
  [
    { recurringPracticeEligibleCount: 6 },
    /^Only review due cards/,
    '/course/chem/study?review=due',
  ],
  [
    { assessmentOptions: [{ assessmentId: 'exam/1', name: 'Chemistry checkpoint' }] },
    'Revise for Chemistry checkpoint',
    '/course/chem/study?assessmentId=exam%2F1',
  ],
  [{}, 'Choose exam questions', '/course/chem/questions'],
])('starts with %o and closes', (snapshot, name, to) => {
  flow = plan(snapshot);
  const { onClose } = open();
  fireEvent.click(screen.getByRole('button', { name }));
  expect(navigate).toHaveBeenCalledWith(to);
  expect(onClose).toHaveBeenCalledOnce();
});

it('offers only what would do something', () => {
  flow = plan({ recurringPracticeEligibleCount: 6 }, { kind: 'practice', mode: 'recurring' });
  open();
  for (const name of [/^Only review due/, /^Review earlier/, /^Practise for exam/, /^Revise for/])
    expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Choose exam questions' })).toBeInTheDocument();
});

it('practises the whole course or one lesson until all correct', async () => {
  const { onClose } = open();
  const details = screen.getByText('Practise until all correct').closest('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  fireEvent.click(await screen.findByRole('button', { name: 'Start practising' }));
  expect(navigate).toHaveBeenLastCalledWith('/course/chem/learn?mode=simple');
  expect(onClose).toHaveBeenCalledOnce();
  fireEvent.change(screen.getByLabelText('What to practise'), { target: { value: 'l1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Start practising' }));
  expect(navigate).toHaveBeenLastCalledWith('/lesson/l1/learn?mode=simple');
});

it('shows nothing until the choices are known', () => {
  flow = undefined;
  open();
  expect(screen.queryByRole('button', { name: 'Choose exam questions' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Close other ways to study' })).toBeInTheDocument();
});

it('takes focus without scrolling and hands it back when dismissed', () => {
  const focus = vi.spyOn(HTMLElement.prototype, 'focus');
  const { unmount, anchor, onClose } = open();
  const heading = screen.getByRole('heading', { name: 'Other ways to study' });
  expect(heading).toHaveFocus();
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  focus.mockRestore();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledOnce();
  expect(navigate).not.toHaveBeenCalled();
  unmount();
  expect(anchor).toHaveFocus();
});
