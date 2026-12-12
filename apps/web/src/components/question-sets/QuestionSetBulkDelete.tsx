// Multi-question-set selection state, floating action bar and atomic confirmation dialog.
// Mirrors LessonBulkDelete so bulk deletion behaves consistently across lessons and question sets.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { pauseAssetGc } from '../../db/assets';
import { parseQuestionSetPracticeNode } from '../../db/questionSetPracticeNode';
import {
  removeAuthoredQuestionSetsWithSnapshot,
  restoreQuestionSets,
} from '../../questions/questionSetRepository';
import { dialogKeyDown } from '../../hooks/dialogKeys';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { countOf } from '../../utils/plural';
import { BulkBarButton, CardBulkBar } from '../cards/CardBulkBar';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { DialogHeader, DialogPanel } from '../ui/DialogPanel';
import { CheckIcon } from '../ui/icons';
import { useToast } from '../ui/Toast';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export interface SelectableQuestionSetItem {
  id: string;
  title: string;
  contentRevisionId: string | null;
  draftRevisionId: string | null;
}

export function useQuestionSetSelection({
  items,
  enabled,
}: {
  items: readonly SelectableQuestionSetItem[];
  enabled: boolean;
}) {
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const anchorIdRef = useRef<string | null>(null);
  const selectButtonRef = useRef<HTMLButtonElement>(null);

  const itemIds = useMemo(() => items.map((item) => item.id), [items]);
  const itemIdSet = useMemo(() => new Set(itemIds), [itemIds]);

  const exitSelect = useCallback((restoreFocus = false) => {
    setSelectMode(false);
    setSelected(new Set());
    setConfirmOpen(false);
    anchorIdRef.current = null;
    if (restoreFocus) {
      requestAnimationFrame(() => selectButtonRef.current?.focus({ preventScroll: true }));
    }
  }, []);

  const enterSelect = useCallback(() => {
    setSelectMode(true);
    setSelected(new Set());
    setConfirmOpen(false);
    anchorIdRef.current = null;
  }, []);

  useEffect(() => {
    if ((!enabled || items.length === 0) && selectMode) {
      exitSelect(false);
    }
  }, [enabled, items.length, selectMode, exitSelect]);

  useEffect(() => {
    setSelected((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (itemIdSet.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [itemIdSet]);

  useEffect(() => {
    if (confirmOpen && selected.size === 0) {
      setConfirmOpen(false);
    }
  }, [confirmOpen, selected.size]);

  const toggle = useCallback(
    (id: string, shiftKey = false) => {
      const anchorId = anchorIdRef.current;
      anchorIdRef.current = id;
      setSelected((prev) => {
        const next = new Set(prev);
        if (shiftKey && anchorId && anchorId !== id) {
          const anchorIndex = itemIds.indexOf(anchorId);
          const currentIndex = itemIds.indexOf(id);
          if (anchorIndex !== -1 && currentIndex !== -1) {
            const [start, end] =
              anchorIndex < currentIndex
                ? [anchorIndex, currentIndex]
                : [currentIndex, anchorIndex];
            const shouldSelect = !prev.has(id);
            for (let i = start; i <= end; i += 1) {
              if (shouldSelect) next.add(itemIds[i]);
              else next.delete(itemIds[i]);
            }
            return next;
          }
        }
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [itemIds],
  );

  const allSelected = items.length > 0 && items.every((item) => selected.has(item.id));

  const toggleAll = useCallback(() => {
    setSelected((prev) => {
      if (items.length > 0 && items.every((item) => prev.has(item.id))) {
        return new Set();
      }
      return new Set(items.map((item) => item.id));
    });
  }, [items]);

  const selectedItems = useMemo(
    () => items.filter((item) => selected.has(item.id)),
    [items, selected],
  );

  useEffect(() => {
    if (!selectMode || confirmOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        exitSelect(true);
        return;
      }
      if (isEditableTarget(event.target)) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        setSelected(new Set(itemIds));
        return;
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selected.size > 0) {
        event.preventDefault();
        setConfirmOpen(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectMode, confirmOpen, exitSelect, itemIds, selected.size]);

  return {
    selectMode,
    selected,
    selectedItems,
    allSelected,
    confirmOpen,
    setConfirmOpen,
    selectButtonRef,
    enterSelect,
    exitSelect,
    toggle,
    toggleAll,
  };
}

export function QuestionSetBulkBar({
  open,
  selectedCount,
  allSelected,
  onToggleAll,
  onDelete,
}: {
  open: boolean;
  selectedCount: number;
  allSelected: boolean;
  onToggleAll: () => void;
  onDelete: () => void;
}) {
  return (
    <CardBulkBar open={open} label="Selected question sets">
      <BulkBarButton onClick={onToggleAll} aria-pressed={allSelected} className="px-3">
        <span
          className={cn(
            'grid h-5 w-5 place-items-center rounded-full border transition-colors',
            allSelected ? 'border-paper bg-paper text-ink' : 'border-paper/40',
          )}
        >
          {allSelected && <CheckIcon width={12} height={12} />}
        </span>
        {allSelected ? 'Deselect all' : 'Select all'}
      </BulkBarButton>
      <span className="px-2 text-sm font-semibold tabular-nums">{selectedCount} selected</span>
      <BulkBarButton danger disabled={selectedCount === 0} onClick={onDelete}>
        Delete
      </BulkBarButton>
    </CardBulkBar>
  );
}

export function DeleteQuestionSetsDialog({
  courseId,
  items,
  onClose,
  onDeleted,
}: {
  courseId: string;
  items: readonly SelectableQuestionSetItem[];
  onClose: () => void;
  onDeleted: (deletedIds: string[]) => void;
}) {
  const trapRef = useFocusTrap(true, { autoFocusSelector: '[data-cancel]' });
  const { notify } = useToast();
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);
  const itemsKey = useMemo(
    () =>
      items
        .map((item) => `${item.id}:${item.contentRevisionId ?? ''}:${item.draftRevisionId ?? ''}`)
        .join('\n'),
    [items],
  );

  const blockers = useLiveQuery(async () => {
    const publishedIds = new Set(
      items.filter((item) => item.contentRevisionId !== null).map((item) => item.id),
    );
    if (publishedIds.size === 0) {
      return { blockedSetIds: [] as string[], activityNames: [] as string[] };
    }
    const nodes = await db.practiceNodes.where('courseId').equals(courseId).toArray();
    const blockedSetIds = new Set<string>();
    const activityNames: string[] = [];
    for (const node of nodes) {
      if (node.type !== 'question-set') continue;
      const parsed = parseQuestionSetPracticeNode(node);
      const matching = parsed.questionSetIds.filter((id) => publishedIds.has(id));
      if (matching.length > 0) {
        activityNames.push(node.name);
        for (const id of matching) blockedSetIds.add(id);
      }
    }
    return { blockedSetIds: [...blockedSetIds], activityNames };
  }, [courseId, itemsKey]);

  const title =
    items.length === 1
      ? `Delete ${items[0].title || 'Untitled set'}?`
      : `Delete ${countOf(items.length, 'question set')}?`;

  const confirmLabel =
    items.length === 1 ? 'Delete question set' : `Delete ${countOf(items.length, 'question set')}`;

  const allDraftOnly = items.every((item) => item.contentRevisionId === null);
  const blocked = (blockers?.blockedSetIds.length ?? 0) > 0;

  const consequence = (() => {
    if (!blockers) return '\u00a0';
    if (blockers.blockedSetIds.length > 0) {
      const activityNoun = blockers.activityNames.length === 1 ? 'activity' : 'activities';
      const activityPronoun =
        blockers.activityNames.length === 1 ? 'that activity' : 'those activities';
      if (items.length === 1) {
        return `This question set is used by path ${activityNoun}: ${blockers.activityNames.join(', ')}. Remove it from ${activityPronoun} before deleting it.`;
      }
      const blockedCount = blockers.blockedSetIds.length;
      return `${countOf(blockedCount, 'selected question set')} ${blockedCount === 1 ? 'is' : 'are'} used by path ${activityNoun}: ${blockers.activityNames.join(', ')}. Remove ${blockedCount === 1 ? 'it' : 'them'} from ${activityPronoun} before deleting.`;
    }
    if (allDraftOnly) {
      return items.length === 1
        ? 'This unpublished draft will be deleted.'
        : 'These unpublished drafts will be deleted.';
    }
    return 'Saved attempts will remain.';
  })();

  async function confirm() {
    if (deletingRef.current || items.length === 0 || blocked) return;
    deletingRef.current = true;
    setDeleting(true);
    // Keep orphaned question-set images alive for the full Undo toast window, with a bounded
    // fallback so GC cannot remain paused if newer toasts evict this one without firing onDismiss.
    const releaseRaw = pauseAssetGc();
    const gcFallback = window.setTimeout(releaseRaw, 15_000);
    const releaseAssetGc = () => {
      window.clearTimeout(gcFallback);
      releaseRaw();
    };
    const targets = items.map((item) => ({
      setId: item.id,
      expectedContentRevisionId: item.contentRevisionId,
      expectedDraftRevisionId: item.draftRevisionId,
    }));
    const deletedIds = items.map((item) => item.id);
    try {
      const snapshot = await removeAuthoredQuestionSetsWithSnapshot(courseId, targets);
      onDeleted(deletedIds);
      if (!snapshot) {
        releaseAssetGc();
        return;
      }
      const uniqueDeletedIds = new Set([
        ...snapshot.records.map((record) => record.id),
        ...snapshot.drafts.map((draft) => draft.content.id),
      ]);
      const deletedCount = uniqueDeletedIds.size;
      const summary =
        deletedCount === 1
          ? `${items[0].title || 'Untitled set'} deleted.`
          : `${countOf(deletedCount, 'question set')} deleted.`;
      let restoring = false;
      notify(summary, 'neutral', {
        actionLabel: 'Undo',
        replaceKey: `question-sets-delete-${deletedIds.join('\n')}`,
        onAction: () => {
          restoring = true;
          restoreQuestionSets(snapshot)
            .catch(() =>
              notify(
                deletedCount === 1
                  ? 'The question set could not be restored.'
                  : 'The question sets could not be restored.',
                'negative',
              ),
            )
            .finally(releaseAssetGc);
        },
        onDismiss: () => {
          if (!restoring) releaseAssetGc();
        },
      });
    } catch (err) {
      releaseAssetGc();
      deletingRef.current = false;
      setDeleting(false);
      notify(
        err instanceof Error
          ? err.message
          : items.length === 1
            ? 'Could not delete the selected question set.'
            : 'Could not delete the selected question sets.',
        'negative',
      );
    }
  }

  return createPortal(
    <DialogPanel
      label={title}
      trapRef={trapRef}
      onBackdropClick={onClose}
      className="max-w-md"
      onKeyDown={dialogKeyDown({ onCancel: onClose })}
    >
      <DialogHeader title={title} onClose={onClose} closeLabel="Close" />
      <p className="px-6 py-5 text-sm text-ink-soft" aria-live="polite">
        {consequence}
      </p>
      <footer className="flex justify-end gap-2 border-t border-line px-6 py-4">
        <Button variant="ghost" data-cancel onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="danger"
          onClick={() => void confirm()}
          disabled={deleting || !blockers || blocked}
        >
          {confirmLabel}
        </Button>
      </footer>
    </DialogPanel>,
    document.body,
  );
}
