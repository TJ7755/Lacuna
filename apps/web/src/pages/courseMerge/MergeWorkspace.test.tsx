import 'fake-indexeddb/auto';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { domAnimation, LazyMotion } from 'motion/react';
import { expect, it, vi } from 'vitest';
import { createCourseCard } from '../../db/cardRepository';
import { createCourse } from '../../db/courseRepository';
import { previewCourseMerge } from '../../db/mergeCourses';
import { recordReview } from '../../db/reviewRepository';
import { db } from '../../db/schema';
import { MergeWorkspace } from './MergeWorkspace';

it('sorts keyboard decisions, advances to the next card and applies only included cards', async () => {
  await db.delete();
  await db.open();
  const destination = await createCourse('Music theory');
  const source = await createCourse('Revision');
  for (const prompt of ['Syncopation', 'Anacrusis', 'Hemiola']) {
    await createCourseCard(source.id, 'front_back', prompt, `Answer for ${prompt}`);
  }
  const preview = await previewCourseMerge(destination.id, { courseIds: [source.id], files: [] });
  const onApply = vi.fn();
  render(
    <LazyMotion features={domAnimation}>
      <MergeWorkspace
        preview={preview}
        files={[]}
        busy={false}
        onEdit={() => {}}
        onApply={onApply}
      />
    </LazyMotion>,
  );
  const workspace = screen.getByRole('region', { name: 'Merge review' });
  const rows = within(workspace);
  const pending = rows.getByRole('button', { name: 'To review, 3 items' });
  const included = rows.getByRole('button', { name: 'Included, 0 items' });
  const skipped = rows.getByRole('button', { name: 'Skipped, 0 items' });
  expect(included).toBeDisabled();
  expect(skipped).toBeDisabled();
  const selected = () => rows.getByRole('button', { current: true });
  const first = selected().getAttribute('aria-label');
  fireEvent.keyDown(pending, { key: 'ArrowDown' });
  const second = selected().getAttribute('aria-label');
  expect(second).not.toBe(first);
  expect(pending).toHaveAttribute('aria-pressed', 'true');
  fireEvent.keyDown(selected(), { key: 'ArrowUp' });
  expect(selected()).toHaveAttribute('aria-label', first);

  fireEvent.keyDown(selected(), { key: 'ArrowRight' });
  expect(selected()).toHaveAttribute('aria-label', second);
  expect(selected()).toHaveFocus();
  expect(included).toHaveAccessibleName('Included, 1 item');
  expect(rows.getByRole('status')).toHaveTextContent(`Included ${first!.split(',')[0]}`);
  fireEvent.keyDown(selected(), { key: 'ArrowLeft' });
  expect(skipped).toHaveAccessibleName('Skipped, 1 item');
  expect(rows.getByRole('status')).toHaveTextContent(`Skipped ${second!.split(',')[0]}`);
  const remaining = selected().getAttribute('aria-label');
  expect(remaining).not.toBe(second);
  expect(remaining).not.toBe(first);

  expect(included).toBeEnabled();
  expect(skipped).toBeEnabled();
  fireEvent.click(included);
  expect(selected()).toHaveAccessibleName(new RegExp(first!.split(',')[0]));
  fireEvent.click(rows.getByRole('button', { name: 'Edit result' }));
  fireEvent.change(rows.getByRole('textbox', { name: 'Back' }), {
    target: { value: 'Draft answer' },
  });
  fireEvent.click(rows.getByRole('button', { name: 'Merge' }));
  const firstKey = preview.cardItems.find(
    (item) => item.incoming[0].content.front === first!.split(',')[0],
  )!.key;
  expect(onApply.mock.lastCall?.[0].cards[firstKey]).toEqual({ primary: 0 });
  fireEvent.click(skipped);
  expect(selected()).toHaveAccessibleName(new RegExp(second!.split(',')[0]));

  fireEvent.click(rows.getByRole('button', { name: 'Merge' }));
  expect(onApply).toHaveBeenCalledWith({
    notes: {},
    images: {},
    cards: Object.fromEntries(
      preview.cardItems.map((item) => [
        item.key,
        { primary: item.incoming[0].content.front === first!.split(',')[0] ? 0 : -1 },
      ]),
    ),
  });

  fireEvent.keyDown(selected(), { key: 'Enter' });
  expect(skipped).toBeDisabled();
  expect(pending).toHaveAttribute('aria-pressed', 'true');
  expect(selected()).toHaveAttribute('aria-label', remaining);

  fireEvent.keyDown(selected(), { key: 'ArrowRight' });
  expect(rows.getByRole('heading', { name: 'Ready to merge' })).toBeVisible();
  expect(rows.getByRole('button', { name: 'Merge' })).toBeEnabled();

  fireEvent.click(included);
  for (let index = 0; index < 3; index++) fireEvent.keyDown(selected(), { key: 'ArrowLeft' });
  expect(rows.getByRole('heading', { name: 'Nothing to merge' })).toBeVisible();
  expect(rows.getByRole('button', { name: 'Merge' })).toBeDisabled();
});

it('enables Merge when identical courses still have progress to carry over', async () => {
  await db.delete();
  await db.open();
  const destination = await createCourse('Biology');
  const source = await createCourse('Biology copy');
  await createCourseCard(destination.id, 'front_back', 'Osmosis', 'Water movement');
  const sourceCard = await createCourseCard(source.id, 'front_back', 'Osmosis', 'Water movement');
  await recordReview({
    card: sourceCard,
    deck: source,
    kind: 'course',
    sessionId: 'session-1',
    eventId: 'event-1',
    sessionKind: 'deck',
    grade: 3,
    correct: true,
    responseTimeSec: 2,
    distracted: false,
    now: 1_700_000_000_000,
  });

  const preview = await previewCourseMerge(destination.id, { courseIds: [source.id], files: [] });
  expect(preview.cardItems).toHaveLength(0);
  expect(preview.progressUpdates).toBe(1);

  const onApply = vi.fn();
  render(
    <LazyMotion features={domAnimation}>
      <MergeWorkspace
        preview={preview}
        files={[]}
        busy={false}
        onEdit={() => {}}
        onApply={onApply}
      />
    </LazyMotion>,
  );
  const workspace = screen.getByRole('region', { name: 'Merge review' });
  const rows = within(workspace);
  expect(rows.getByRole('heading', { name: 'Ready to merge' })).toBeVisible();
  const mergeButton = rows.getByRole('button', { name: 'Merge' });
  expect(mergeButton).toBeEnabled();
  fireEvent.click(mergeButton);
  expect(onApply).toHaveBeenCalledWith({ notes: {}, cards: {}, images: {} });
});
