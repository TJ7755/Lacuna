import { fireEvent, render, screen } from '@testing-library/react';
import type { Card } from '@lacuna/core/db/types';
import { LazyMotion, domAnimation } from 'motion/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { expectAppDestination } from '../../../../../tests/helpers/expectAppDestination';
import { LessonCardsList } from './LessonCardsList';

vi.mock('../../state/useCourseData', () => ({ useOcclusions: () => [] }));

it('keeps links inside a card working while its row opens the card', async () => {
  const card = {
    id: 'card',
    type: 'front_back',
    front: 'Read [Reference](https://example.com)',
    back: 'Answer',
    lastReviewed: null,
    due: null,
  } as Card;
  render(
    <LazyMotion features={domAnimation}>
      <MemoryRouter>
        <LessonCardsList courseId="c1" lessonId="l1" cards={[card]} editable={false} />
      </MemoryRouter>
    </LazyMotion>,
  );
  const reference = await screen.findByRole('link', { name: 'Reference' });
  const click = new MouseEvent('click', { bubbles: true, cancelable: true });
  fireEvent(reference, click);
  expect(click.defaultPrevented).toBe(false);
  expect(reference.closest('.card-row-open')).toBeNull();
  expectAppDestination(
    screen.getByRole('link', { name: 'View card: Read Reference' }),
    '/course/c1/lesson/l1/cards?card=card',
  );
});
