import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { dialogKeyDown } from '../../hooks/dialogKeys';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { removeAuthoredQuestionSet } from '../../questions/questionSetRepository';
import { Button } from '../ui/Button';
import { DialogHeader, DialogPanel } from '../ui/DialogPanel';
import { MoreIcon, ShareIcon, TrashIcon } from '../ui/icons';
import { Menu } from '../ui/Menu';

export function QuestionSetLibraryActions({
  courseId,
  setId,
  title,
  contentRevisionId,
  draftRevisionId,
  onRemoved,
}: {
  courseId: string;
  setId: string;
  title: string;
  contentRevisionId: string | null;
  draftRevisionId: string | null;
  onRemoved: () => void;
}) {
  const navigate = useNavigate();
  const pending = useRef(false);
  const [confirmation, setConfirmation] = useState<{
    expectedContentRevisionId: string | null;
    expectedDraftRevisionId: string | null;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const cancel = () => {
    if (pending.current) return;
    setConfirmation(null);
    setError('');
  };

  const remove = async () => {
    if (!confirmation || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await removeAuthoredQuestionSet(courseId, setId, confirmation);
      setConfirmation(null);
      onRemoved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not remove this set.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <Menu
        label={`Options for ${title}`}
        triggerWidth={44}
        items={[
          {
            label: 'Share course',
            icon: <ShareIcon width={16} height={16} />,
            disabled: busy,
            onSelect: () => {
              void navigate(`/share?courseId=${encodeURIComponent(courseId)}`);
            },
          },
          {
            label: 'Remove set',
            icon: <TrashIcon width={16} height={16} />,
            disabled: busy,
            onSelect: () => {
              setError('');
              setConfirmation({
                expectedContentRevisionId: contentRevisionId,
                expectedDraftRevisionId: draftRevisionId,
              });
            },
          },
        ]}
      >
        <MoreIcon width={18} height={18} />
      </Menu>
      {confirmation &&
        createPortal(
          <RemoveQuestionSetDialog
            title={title}
            busy={busy}
            error={error}
            onCancel={cancel}
            onConfirm={() => void remove()}
          />,
          document.body,
        )}
    </>
  );
}

function RemoveQuestionSetDialog({
  title,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  title: string;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const trapRef = useFocusTrap(true, { autoFocusSelector: '[data-cancel]' });
  useEffect(() => {
    if (!busy && error) {
      trapRef.current?.querySelector<HTMLButtonElement>('[data-cancel]')?.focus();
    }
  }, [busy, error, trapRef]);
  return (
    <DialogPanel
      label={`Remove ${title}?`}
      trapRef={trapRef}
      onBackdropClick={onCancel}
      className="max-w-md"
      onKeyDown={dialogKeyDown({ onCancel })}
    >
      <DialogHeader title={`Remove ${title}?`} onClose={onCancel} closeLabel="Close" />
      <div className="px-6 py-5">
        <p className="text-sm text-ink-soft">Remove this set? Saved attempts will remain.</p>
        {busy && (
          <p role="status" className="sr-only">
            Removing…
          </p>
        )}
        {error && (
          <p role="alert" className="qs-error mt-4">
            {error}
          </p>
        )}
      </div>
      <footer className="flex justify-end gap-2 border-t border-line px-6 py-4">
        <Button variant="ghost" data-cancel disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="danger" disabled={busy} onClick={onConfirm}>
          Remove set
        </Button>
      </footer>
    </DialogPanel>
  );
}
