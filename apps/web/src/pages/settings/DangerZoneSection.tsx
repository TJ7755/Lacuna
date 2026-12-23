import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ConfirmInlineSwap } from '../../components/ui/ConfirmInline';
import { useToast } from '../../components/ui/Toast';
import { SettingRow } from './SettingsUi';

export interface DangerZoneSectionProps {
  /** Singular label for the entity being deleted, e.g. "deck" or "course". */
  entityLabel: string;
  /** Name shown in the delete toast, e.g. the deck or course's own name. */
  entityName: string;
  /** What else goes with it, when the name does not say. */
  description?: string;
  /**
   * Take a restorable snapshot immediately before deletion. May resolve to null
   * when there is nothing left to snapshot (e.g. the entity vanished after the
   * page loaded), in which case the toast offers no Undo action.
   */
  snapshot: () => Promise<unknown>;
  /** Delete the entity. */
  onDelete: () => Promise<void>;
  /** Restore the entity from a snapshot previously returned by `snapshot`. */
  onRestore: (snapshot: unknown) => Promise<void>;
  /** Called after deletion completes, typically to navigate away. */
  onDeleted: () => void;
  /** Only the button, for an editor's heading; a settings row otherwise. */
  bare?: boolean;
}

/**
 * Danger-zone delete section shared by deck/course settings pages. Consequences are
 * confirmed before the recoverable snapshot-and-delete operation runs.
 */
export function DangerZoneSection({
  entityLabel,
  entityName,
  description,
  snapshot,
  onDelete,
  onRestore,
  onDeleted,
  bare = false,
}: DangerZoneSectionProps) {
  const { notify } = useToast();
  const [confirming, setConfirming] = useState(false);

  async function handleDelete() {
    try {
      const snap = await snapshot();
      await onDelete();
      // A null snapshot cannot be restored, so offer no Undo in that case.
      notify(
        `'${entityName}' deleted.`,
        'neutral',
        snap === null || snap === undefined
          ? undefined
          : {
              actionLabel: 'Undo',
              onAction: () => {
                void onRestore(snap).catch((error: unknown) => {
                  notify(
                    error instanceof Error ? error.message : 'Could not undo that deletion.',
                    'negative',
                  );
                });
              },
            },
      );
      onDeleted();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : `Could not delete the ${entityLabel}.`,
        'negative',
      );
    }
  }

  const action = (
    <ConfirmInlineSwap
      active={confirming}
      message={`Delete '${entityName}' and its local study data?`}
      confirmLabel={`Delete ${entityLabel}`}
      onCancel={() => setConfirming(false)}
      onConfirm={handleDelete}
    >
      <Button
        variant={bare ? 'ghost' : 'danger'}
        size="sm"
        aria-label={`Delete ${entityLabel}`}
        className={bare ? 'hover:bg-negative/10 hover:text-negative' : undefined}
        onClick={() => setConfirming(true)}
      >
        {bare ? 'Delete' : `Delete ${entityLabel}`}
      </Button>
    </ConfirmInlineSwap>
  );
  if (bare) return action;
  return (
    <SettingRow label="Delete">
      {action}
      {description && <span className="setting-aside">{description}</span>}
    </SettingRow>
  );
}
