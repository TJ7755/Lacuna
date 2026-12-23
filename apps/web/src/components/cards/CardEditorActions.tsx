// Repeat-save leads new-card capture; editing leads with Save changes.
// They wait at the foot of the page, and above the keyboard on touch.

import type { Ref } from 'react';
import { Button } from '../ui/Button';

interface CardEditorActionsProps {
  editing: boolean;
  canSave: boolean;
  /** Cards already added this sitting; turns Cancel into Done. */
  addedCount: number;
  onCancel: () => void;
  onSave: (andAnother: boolean) => void;
  saveAddRef: Ref<HTMLButtonElement>;
  saveRef: Ref<HTMLButtonElement>;
}

export function CardEditorActions({
  editing,
  canSave,
  addedCount,
  onCancel,
  onSave,
  saveAddRef,
  saveRef,
}: CardEditorActionsProps) {
  return (
    <footer role="region" aria-label="Card editor actions" className="course-foot">
      <div className="editor-actions">
        {!editing && (
          <Button
            ref={saveAddRef}
            variant="primary"
            size="lg"
            data-lead=""
            onClick={() => onSave(true)}
            disabled={!canSave}
          >
            Save &amp; add another
          </Button>
        )}
        <Button
          ref={saveRef}
          variant={editing ? 'primary' : 'secondary'}
          size="lg"
          data-lead={editing ? '' : undefined}
          onClick={() => onSave(false)}
          disabled={!canSave}
        >
          {editing ? 'Save changes' : 'Add card'}
        </Button>
        <Button variant="ghost" size="lg" onClick={onCancel}>
          {!editing && addedCount > 0 ? 'Done' : 'Cancel'}
        </Button>
      </div>
      {!editing && (
        // Holds its line before the first save, so the buttons never move.
        <span role="status" className="editor-tally">
          {addedCount > 0 ? `${addedCount} added` : ''}
        </span>
      )}
    </footer>
  );
}
