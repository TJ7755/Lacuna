import { useEffect, useRef, type ComponentProps } from 'react';
import { SegmentedPills } from '../ui/SegmentedPills';
import './editor.css';

/** What is being made: one row as wide as the sheet beneath it, scrolling on narrow screens. */
export function EditorKinds<T extends string>(
  props: Omit<ComponentProps<typeof SegmentedPills<T>>, 'stack' | 'className'>,
) {
  const row = useRef<HTMLDivElement>(null);
  const { value } = props;
  // The row scrolls, so the choice is brought into it.
  useEffect(() => {
    const track = row.current;
    const chosen = track?.querySelector<HTMLElement>(
      '[aria-pressed="true"], [aria-checked="true"]',
    );
    if (!track || !chosen) return;
    const over = chosen.getBoundingClientRect();
    const edge = track.getBoundingClientRect();
    if (over.left < edge.left + 20) track.scrollLeft += over.left - edge.left - 20;
    else if (over.right > edge.right - 20) track.scrollLeft += over.right - edge.right + 20;
  }, [value]);
  return (
    <div ref={row} className="editor-kinds">
      <SegmentedPills<T> {...props} stack={false} />
    </div>
  );
}
