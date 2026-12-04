import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { domAnimation, LazyMotion } from 'motion/react';
import { useState } from 'react';
import { expect, it } from 'vitest';
import type { CourseMergeDecision } from '../../db/mergeCourses';
import { MergeItemEditor, type ReviewItem } from './MergeItemEditor';

function renderEditor(item: ReviewItem) {
  function Editor() {
    const [decision, setDecision] = useState<CourseMergeDecision>();
    return (
      <MergeItemEditor
        item={item}
        decision={decision}
        onChange={setDecision}
        sourceIndex={0}
        onSourceChange={() => {}}
        resolveMedia={(text) => text}
        disabled={false}
      />
    );
  }
  render(
    <LazyMotion features={domAnimation}>
      <Editor />
    </LazyMotion>,
  );
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('can keep the original of an already edited new note', async () => {
  renderEditor({
    id: 'note:summary',
    key: 'summary',
    kind: 'notes',
    lesson: 'Cells',
    incoming: [
      { source: 'Biology', content: { title: 'Published summary', body: 'Cell biology.' } },
    ],
  });
  click('Edit result');
  fireEvent.change(screen.getByRole('textbox', { name: 'Note title' }), {
    target: { value: 'My summary' },
  });
  click('Add copy');
  click('Preview result');
  await waitFor(() => expect(screen.getByText('My summary')).toBeVisible());
  expect(screen.getByText('Separate copy from Biology')).toBeVisible();
  expect(screen.getAllByText('Published summary')).toHaveLength(2);
});

it('keeps the edited graded answer when adding the original numeric card as a copy', async () => {
  renderEditor({
    id: 'card:algebra',
    key: 'algebra',
    kind: 'cards',
    lesson: 'Algebra',
    current: { title: 'Find x.', body: 'Current answer', textType: 'front_back' },
    incoming: [
      {
        source: 'Maths',
        content: {
          title: 'Find x.',
          body: '',
          textType: 'numeric',
          payload: { v: 1, kind: 'numeric', answer: { kind: 'exact', value: '4' } },
        },
      },
    ],
  });
  click('Use incoming');
  click('Edit result');
  fireEvent.change(screen.getByRole('textbox', { name: 'Expected answer' }), {
    target: { value: '5' },
  });
  click('Add copy');
  click('Preview result');
  await waitFor(() => expect(screen.getByText('5')).toBeVisible());
  expect(screen.getAllByText('4')).toHaveLength(2);
});

it('offers a copy when a numeric card cannot replace a linked reverse pair', () => {
  renderEditor({
    id: 'card:pair',
    key: 'pair',
    kind: 'cards',
    lesson: 'Algebra',
    paired: true,
    current: { title: 'Find x.', body: 'Current answer', textType: 'front_back' },
    incoming: [
      {
        source: 'Maths',
        content: {
          title: 'Find x.',
          body: 'Show your working.',
          textType: 'numeric',
          payload: { v: 1, kind: 'numeric', answer: { kind: 'exact', value: '4' } },
        },
      },
    ],
  });
  expect(screen.getByRole('button', { name: 'Use incoming' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Keep both' })).toBeEnabled();
});
