// Multi-lesson selection state, floating action bar and atomic confirmation dialog.
// Shared by CourseOverview (Edit mode) and LessonManagementSection (Course settings).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Lesson } from '@lacuna/core/db/types';
import { db } from '../../db/schema';
import { pauseAssetGc } from '../../db/assets';
import { deleteLessonsWithSnapshot, restoreLessons } from '../../db/lessonRepository';
import { dialogKeyDown } from '../../hooks/dialogKeys';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { countOf } from '../../utils/plural';
import { BulkBarButton, CardBulkBar } from '../cards/CardBulkBar';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { DialogHeader, DialogPanel } from '../ui/DialogPanel';
import { CheckIcon } from '../ui/icons';
import { useToast } from '../ui/Toast';
import { lessonDeletionConsequence } from './LessonActionsMenu';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/** What deleteLessons removes and what it keeps, in the learner's terms. */
export function lessonsDeletionConsequence(
  lessonCount: number,
  noteCount: number,
  cardCount: number,
): string {
  if (lessonCount === 1) return lessonDeletionConsequence(noteCount, cardCount);
  const notes =
    noteCount > 0 ? `Their ${countOf(noteCount, 'note')} will be deleted.` : 'They have no notes.';
  const cards =
    cardCount > 0
      ? `Their ${countOf(cardCount, 'card')} ${cardCount === 1 ? 'stays' : 'stay'} in the course without a lesson.`
      : 'They have no cards.';
  return `${notes} ${cards}`;
}

export function useLessonSelection({
  lessons,
  enabled,
}: {
  lessons: readonly Lesson[];
  enabled: boolean;
}) {
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const anchorIdRef = useRef<string | null>(null);
  const selectButtonRef = useRef<HTMLButtonElement>(null);

  const lessonIds = useMemo(() => lessons.map((lesson) => lesson.id), [lessons]);
  const lessonIdSet = useMemo(() => new Set(lessonIds), [lessonIds]);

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

  // Exit selection mode if authoring turns off or all lessons disappear.
  useEffect(() => {
    if ((!enabled || lessons.length === 0) && selectMode) {
      exitSelect(false);
    }
  }, [enabled, lessons.length, selectMode, exitSelect]);

  // Prune any selected ids that no longer exist in the lesson list.
  useEffect(() => {
    setSelected((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (lessonIdSet.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [lessonIdSet]);

  // Close the confirmation dialog if all selected lessons disappeared (e.g. from another tab).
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
          const anchorIndex = lessonIds.indexOf(anchorId);
          const currentIndex = lessonIds.indexOf(id);
          if (anchorIndex !== -1 && currentIndex !== -1) {
            const [start, end] =
              anchorIndex < currentIndex
                ? [anchorIndex, currentIndex]
                : [currentIndex, anchorIndex];
            const shouldSelect = !prev.has(id);
            for (let i = start; i <= end; i += 1) {
              if (shouldSelect) next.add(lessonIds[i]);
              else next.delete(lessonIds[i]);
            }
            return next;
          }
        }
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [lessonIds],
  );

  const allSelected = lessons.length > 0 && lessons.every((lesson) => selected.has(lesson.id));

  const toggleAll = useCallback(() => {
    setSelected((prev) => {
      if (lessons.length > 0 && lessons.every((lesson) => prev.has(lesson.id))) {
        return new Set();
      }
      return new Set(lessons.map((lesson) => lesson.id));
    });
  }, [lessons]);

  const selectedLessons = useMemo(
    () => lessons.filter((lesson) => selected.has(lesson.id)),
    [lessons, selected],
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
        setSelected(new Set(lessonIds));
        return;
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selected.size > 0) {
        event.preventDefault();
        setConfirmOpen(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectMode, confirmOpen, exitSelect, lessonIds, selected.size]);

  return {
    selectMode,
    selected,
    selectedLessons,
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

export function LessonBulkBar({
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
    <CardBulkBar open={open} label="Selected lessons">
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

export function DeleteLessonsDialog({
  lessons,
  onClose,
  onDeleted,
}: {
  lessons: readonly Lesson[];
  onClose: () => void;
  onDeleted: (deletedIds: string[]) => void;
}) {
  const trapRef = useFocusTrap(true, { autoFocusSelector: '[data-cancel]' });
  const { notify } = useToast();
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);
  const ids = useMemo(() => lessons.map((lesson) => lesson.id), [lessons]);
  const idsKey = ids.join('\n');

  const counts = useLiveQuery(async () => {
    if (ids.length === 0) return { notes: 0, cards: 0 };
    const [notes, primaryCardIds, linkedCards] = await Promise.all([
      db.notes.where('lessonId').anyOf(ids).count(),
      db.cards.where('primaryLessonId').anyOf(ids).primaryKeys(),
      db.lessonCards.where('lessonId').anyOf(ids).toArray(),
    ]);
    return {
      notes,
      cards: new Set([...primaryCardIds, ...linkedCards.map((link) => link.cardId)]).size,
    };
  }, [idsKey]);

  const title =
    lessons.length === 1
      ? `Delete ${lessons[0].name}?`
      : `Delete ${countOf(lessons.length, 'lesson')}?`;
  const confirmLabel =
    lessons.length === 1 ? 'Delete lesson' : `Delete ${countOf(lessons.length, 'lesson')}`;

  async function confirm() {
    if (deletingRef.current || ids.length === 0) return;
    deletingRef.current = true;
    setDeleting(true);
    // Keep orphaned note images alive for the full Undo toast window, with a bounded fallback
    // so GC cannot remain paused if newer toasts evict this one without firing onDismiss.
    const releaseRaw = pauseAssetGc();
    const gcFallback = window.setTimeout(releaseRaw, 15_000);
    const releaseAssetGc = () => {
      window.clearTimeout(gcFallback);
      releaseRaw();
    };
    try {
      const snapshot = await deleteLessonsWithSnapshot(ids);
      onDeleted(ids);
      if (!snapshot) {
        releaseAssetGc();
        return;
      }
      const deletedCount = snapshot.lessons.length;
      const summary =
        deletedCount === 1
          ? `${snapshot.lessons[0].name} deleted.`
          : `${countOf(deletedCount, 'lesson')} deleted.`;
      let restoring = false;
      notify(summary, 'neutral', {
        actionLabel: 'Undo',
        replaceKey: `lessons-delete-${idsKey}`,
        onAction: () => {
          restoring = true;
          restoreLessons(snapshot)
            .catch(() =>
              notify(
                deletedCount === 1
                  ? 'The lesson could not be restored.'
                  : 'The lessons could not be restored.',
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
          : lessons.length === 1
            ? 'Could not delete the lesson.'
            : 'Could not delete the lessons.',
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
        {counts ? lessonsDeletionConsequence(lessons.length, counts.notes, counts.cards) : '\u00a0'}
      </p>
      <footer className="flex justify-end gap-2 border-t border-line px-6 py-4">
        <Button variant="ghost" data-cancel onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" onClick={() => void confirm()} disabled={deleting || !counts}>
          {confirmLabel}
        </Button>
      </footer>
    </DialogPanel>,
    document.body,
  );
}
