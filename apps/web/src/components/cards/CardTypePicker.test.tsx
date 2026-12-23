import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CardTypePicker } from './CardTypePicker';

describe('CardTypePicker', () => {
  it('chooses a type, and opens the kinds with editors of their own', () => {
    const onChange = vi.fn();
    const onNewSequence = vi.fn();
    const onNewOcclusion = vi.fn();
    render(
      <CardTypePicker
        value="front_back"
        onChange={onChange}
        onNewSequence={onNewSequence}
        onNewOcclusion={onNewOcclusion}
      />,
    );
    expect(screen.getByRole('button', { name: 'Front / back' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sequence' }));
    fireEvent.click(screen.getByRole('button', { name: 'Picture' }));
    expect(onNewSequence).toHaveBeenCalledOnce();
    expect(onNewOcclusion).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Audio' }));
    expect(onChange).toHaveBeenCalledWith('audio');
  });

  it('offers no other editors for an existing card', () => {
    render(<CardTypePicker value="working" onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Working' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Sequence' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Picture' })).not.toBeInTheDocument();
  });
});
