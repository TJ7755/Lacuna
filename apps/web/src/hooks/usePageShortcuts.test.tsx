import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePageShortcuts } from './usePageShortcuts';

function Host({ onStudy }: { onStudy: () => void }) {
  usePageShortcuts({ s: onStudy });
  return <input aria-label="field" />;
}

describe('usePageShortcuts', () => {
  it('fires on a plain key', () => {
    const onStudy = vi.fn();
    render(<Host onStudy={onStudy} />);
    fireEvent.keyDown(window, { key: 'S' });
    expect(onStudy).toHaveBeenCalledTimes(1);
  });

  it('claims Shift+S once on an ordinary button', () => {
    const onStudy = vi.fn();
    render(<Host onStudy={onStudy} />);
    const { getByRole } = render(<button type="button">Start</button>);
    expect(fireEvent.keyDown(getByRole('button'), { key: 'S', shiftKey: true })).toBe(false);
    expect(onStudy).toHaveBeenCalledTimes(1);
  });

  it.each([{ isComposing: true }, { keyCode: 229 }])('leaves IME input alone (%o)', (event) => {
    const onStudy = vi.fn();
    render(<Host onStudy={onStudy} />);
    expect(fireEvent.keyDown(document.body, { key: 's', ...event })).toBe(true);
    expect(onStudy).not.toHaveBeenCalled();
  });

  it.each(['textbox', 'searchbox', 'combobox', 'listbox'])(
    'leaves nested keys with the %s',
    (role) => {
      const onStudy = vi.fn();
      const owner = vi.fn();
      render(<Host onStudy={onStudy} />);
      const { container } = render(
        <div role={role} onKeyDown={owner}>
          <span>
            <svg />
          </span>
        </div>,
      );
      for (const element of container.querySelectorAll('div, span, svg')) {
        expect(fireEvent.keyDown(element, { key: 's' })).toBe(true);
      }
      expect(owner).toHaveBeenCalledTimes(3);
      expect(onStudy).not.toHaveBeenCalled();
    },
  );

  it('respects the nearest editable boundary for nested targets', () => {
    const onStudy = vi.fn();
    render(<Host onStudy={onStudy} />);
    const { container } = render(
      <div contentEditable suppressContentEditableWarning>
        <svg />
        <span contentEditable={false}>Preview</span>
      </div>,
    );
    const svg = container.querySelector('svg')!;
    expect(fireEvent.keyDown(svg, { key: 's' })).toBe(true);
    svg.setAttribute('contenteditable', 'true');
    expect(fireEvent.keyDown(svg, { key: 's' })).toBe(true);
    expect(onStudy).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(container.querySelector('span')!, { key: 's' })).toBe(false);
    expect(onStudy).toHaveBeenCalledTimes(1);
  });

  it('ignores typing, modifiers and unbound keys', () => {
    const onStudy = vi.fn();
    const { getByLabelText } = render(<Host onStudy={onStudy} />);
    fireEvent.keyDown(getByLabelText('field'), { key: 's' });
    fireEvent.keyDown(document.body, { key: 's', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: 'x' });
    expect(onStudy).not.toHaveBeenCalled();
  });

  it('leaves radio-group keys with their owning control', () => {
    const navigate = vi.fn();
    const choose = vi.fn();
    function Choices() {
      usePageShortcuts({ arrowdown: navigate });
      return (
        <div role="radiogroup" aria-label="Choice">
          <button type="button" role="radio" aria-checked="true" onKeyDown={choose}>
            Reveal
          </button>
        </div>
      );
    }
    const { getByRole } = render(<Choices />);
    fireEvent.keyDown(getByRole('radio'), { key: 'ArrowDown' });
    expect(navigate).not.toHaveBeenCalled();
    expect(choose).toHaveBeenCalledOnce();
  });

  it('ignores keys while a modal dialog is open', () => {
    const onStudy = vi.fn();
    render(<Host onStudy={onStudy} />);
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    document.body.append(dialog);
    fireEvent.keyDown(document.body, { key: 's' });
    dialog.remove();
    expect(onStudy).not.toHaveBeenCalled();
  });
});
