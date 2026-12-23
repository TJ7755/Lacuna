import type { ComponentProps, RefObject } from 'react';
import { ExcludedCards } from './ExcludedCards';
import { PathEditorPopoverContent } from './PathEditorPopover';

export function AssessmentExclusions({
  open,
  trigger,
  close,
  ...cards
}: ComponentProps<typeof ExcludedCards> & {
  open: boolean;
  trigger: RefObject<HTMLButtonElement | null>;
  close: () => void;
}) {
  return (
    <PathEditorPopoverContent
      id="assessment-exclusions"
      label="Cards in this exam"
      open={open}
      trigger={trigger}
      close={close}
      anchorKey={cards.excluded.length ? 'sentence' : 'summary'}
    >
      <div className="w-[min(420px,calc(100vw-56px))] px-3">
        <ExcludedCards {...cards} />
      </div>
    </PathEditorPopoverContent>
  );
}
