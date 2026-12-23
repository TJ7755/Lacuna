import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CardEditorActions } from './CardEditorActions';

it('keeps the same count announcement mounted before and after a repeat save', () => {
  const props = {
    editing: false,
    canSave: true,
    onCancel: vi.fn(),
    onSave: vi.fn(),
    saveAddRef: createRef<HTMLButtonElement>(),
    saveRef: createRef<HTMLButtonElement>(),
  };
  const { rerender } = render(<CardEditorActions {...props} addedCount={0} />);
  const status = screen.getByRole('status');
  expect(status).toBeEmptyDOMElement();
  rerender(<CardEditorActions {...props} addedCount={1} />);
  expect(screen.getByRole('status')).toBe(status);
  expect(status).toHaveTextContent('1 added');
  expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
});
