import 'fake-indexeddb/auto';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { domAnimation, LazyMotion } from 'motion/react';
import { expect, it, vi } from 'vitest';
import { createCourseCard } from '../../db/cardRepository';
import { createCourse } from '../../db/courseRepository';
import { previewCourseMerge } from '../../db/mergeCourses';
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
  fireEvent.click(rows.getByRole('radio', { name: 'Skipped' }));
  expect(rows.getByRole('status')).toHaveTextContent('Nothing skipped yet.');
  expect(rows.queryByRole('searchbox')).not.toBeInTheDocument();
  fireEvent.click(rows.getByRole('radio', { name: 'To review' }));
  const selected = () => rows.getByRole('button', { current: true });
  const first = selected().getAttribute('aria-label');
  fireEvent.keyDown(selected(), { key: 'ArrowRight' });
  const second = selected().getAttribute('aria-label');
  expect(second).not.toBe(first);
  fireEvent.keyDown(selected(), { key: 'ArrowUp' });
  expect(selected()).toHaveAttribute('aria-label', first);

  fireEvent.keyDown(selected(), { key: 'Enter' });
  expect(selected()).toHaveAttribute('aria-label', second);
  fireEvent.keyDown(selected(), { key: 's' });
  const remaining = selected().getAttribute('aria-label');
  expect(remaining).not.toBe(second);
  expect(remaining).not.toBe(first);

  fireEvent.click(rows.getByRole('radio', { name: 'Included' }));
  expect(selected()).toHaveAccessibleName(new RegExp(first!.split(',')[0]));
  fireEvent.click(rows.getByRole('radio', { name: 'Skipped' }));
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
});
