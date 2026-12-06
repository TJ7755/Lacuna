import { MarkdownView } from '../markdown/MarkdownView';
import { Button } from '../ui/Button';
import { SectionCard } from '../ui/SectionCard';
import { MergeVersions } from './MergeVersions';
import type { ReviewField, ReviewRowModel } from './mergeReviewRows';

export function MergeReviewRow({
  row,
  incomingAction,
  onDecision,
  pending,
}: {
  row: ReviewRowModel;
  incomingAction: string;
  onDecision: (accept: boolean) => void;
  pending: boolean;
}) {
  const removal = row.status === 'Removal' || row.conflictRemoval;
  const first = row.fields[0];
  const sharedTitle = first?.state === 'Unchanged' && ['Name', 'Front'].includes(first.label);
  const content = sharedTitle ? row.fields.slice(1) : row.fields;
  const fields = content.filter((field) => field.state !== 'Unchanged' || field.markdown);
  return (
    <SectionCard compact className="min-w-0 space-y-5 rounded-2xl! md:p-7">
      {sharedTitle && (
        <div className="text-xl font-semibold leading-snug text-ink">
          {first.markdown ? <MarkdownView source={first.before} enlargeImages /> : first.before}
        </div>
      )}
      <MergeVersions
        current={<ReviewFields fields={fields} version="before" />}
        incomingLabel="Incoming"
        incoming={
          removal ? (
            <p className="text-sm text-ink">Publisher removed this {row.kind}.</p>
          ) : (
            <ReviewFields fields={fields} version="after" />
          )
        }
      />
      <div role="group" aria-label="Merge result" className="flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => onDecision(false)}>
          {removal && row.status === 'Removal' ? 'Keep' : 'Keep mine'}
        </Button>
        <Button
          data-merge-incoming
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() => onDecision(true)}
        >
          {incomingAction}
        </Button>
      </div>
    </SectionCard>
  );
}

function ReviewFields({ fields, version }: { fields: ReviewField[]; version: 'before' | 'after' }) {
  const longContent = fields.reduce((length, field) => length + field[version].length, 0) > 400;
  return (
    <div
      role={longContent ? 'region' : undefined}
      aria-label={
        longContent ? `${version === 'before' ? 'Current' : 'Incoming'} content` : undefined
      }
      tabIndex={longContent ? 0 : undefined}
      className="max-h-80 min-w-0 space-y-3 overflow-y-auto text-sm text-ink [overflow-wrap:anywhere] [&_img]:max-h-72 [&_img]:object-contain [&_pre]:max-w-full [&_pre]:overflow-x-auto"
    >
      {fields.map((field) => (
        <div key={field.label}>
          <p className="mb-1 text-xs font-medium text-ink-soft">
            {field.label}
            {field.state !== 'Unchanged' && ` (${field.state})`}
          </p>
          {!field[version] ? (
            <p className="text-ink-soft">No content</p>
          ) : field.markdown ? (
            <MarkdownView source={field[version]} enlargeImages />
          ) : (
            <p className="whitespace-pre-wrap">{field[version]}</p>
          )}
        </div>
      ))}
    </div>
  );
}
