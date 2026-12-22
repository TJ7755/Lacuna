import { cn } from '../ui/cn';
import { CheckIcon } from '../ui/icons';

/** The round check that marks a row in a list's select mode. */
export function SelectionMark({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors',
        selected ? 'border-ink bg-ink text-paper' : 'border-line-strong',
      )}
    >
      {selected && <CheckIcon width={12} height={12} />}
    </span>
  );
}
