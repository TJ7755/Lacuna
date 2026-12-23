import type { ReactNode } from 'react';
import { AnimatedDisclosure } from '../ui/AnimatedDisclosure';
import { cn } from '../ui/cn';
import { ChevronDownIcon } from '../ui/icons';

/** A part of the sheet that stays shut, with a one-line summary, until it is wanted. */
export function SheetFold({
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div>
      <h2>
        <button type="button" aria-expanded={open} onClick={onToggle} className="sheet-fold">
          <span>{title}</span>
          <span className="sheet-count">{summary}</span>
          <ChevronDownIcon
            width={16}
            height={16}
            className={cn('ml-auto text-ink-faint transition-transform', open && 'rotate-180')}
          />
        </button>
      </h2>
      <AnimatedDisclosure open={open}>{children}</AnimatedDisclosure>
    </div>
  );
}
