// Multi-lesson selection state, floating action bar and atomic confirmation dialog.
// Shared by CourseOverview (Edit mode) and LessonManagementSection (Course settings).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Lesson, QuestionSetPracticeNode } from '@lacuna/core/db/types';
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

export type SelectablePathItem =
  | { kind: 'lesson'; id: string; lesson: Lesson }
  | { kind: 'practice-question-set'; id: string; node: QuestionSetPracticeNode };

export function usePathItemSelection({
  items,
  enabled,
}: {
  items: readonly SelectablePathItem[];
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

  // Exit selection mode if authoring turns off or all selectable items disappear.
  useEffect(() => {
    if ((!enabled || items.length === 0) && selectMode) {
      exitSelect(false);
    }
  }, [enabled, items.length, selectMode, exitSelect]);

  // Prune any selected ids that no longer exist in the list.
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

  // Close the confirmation dialog if all selected items disappeared (e.g. from another tab).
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

  const selectedLessons = useMemo(
    () =>
      items.flatMap((item) =>
        item.kind === 'lesson' && selected.has(item.id) ? [item.lesson] : [],
      ),
    [items, selected],
  );

  const selectedPracticeNodes = useMemo(
    () =>
      items.flatMap((item) =>
        item.kind === 'practice-question-set' && selected.has(item.id) ? [item.node] : [],
      ),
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
    selectedLessons,
    selectedPracticeNodes,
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

export function useLessonSelection({
  lessons,
  enabled,
}: {
  lessons: readonly Lesson[];
  enabled: boolean;
}) {
  const items = useMemo<SelectablePathItem[]>(
    () => lessons.map((lesson) => ({ kind: 'lesson', id: lesson.id, lesson })),
    [lessons],
  );
  return usePathItemSelection({ items, enabled });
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

function activityCountLabel(count: number): string {
  return count === 1 ? '1 practice activity' : `${count} practice activities`;
}

export function DeleteLessonsDialog({
  lessons,
  practiceNodes = [],
  onClose,
  onDeleted,
}: {
  lessons: readonly Lesson[];
  practiceNodes?: readonly QuestionSetPracticeNode[];
  onClose: () => void;
  onDeleted: (deletedIds: string[]) => void;
}) {
  const trapRef = useFocusTrap(true, { autoFocusSelector: '[data-cancel]' });
  const { notify } = useToast();
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);
  const lessonIds = useMemo(() => lessons.map((lesson) => lesson.id), [lessons]);
  const practiceNodeIds = useMemo(() => practiceNodes.map((node) => node.id), [practiceNodes]);
  const lessonIdsKey = lessonIds.join('\n');
  const allIdsKey = `${lessonIdsKey}\n--\n${practiceNodeIds.join('\n')}`;
  const totalSelected = lessons.length + practiceNodes.length;

  const counts = useLiveQuery(async () => {
    if (lessonIds.length === 0) return { notes: 0, cards: 0 };
    const [notes, primaryCardIds, linkedCards] = await Promise.all([
      db.notes.where('lessonId').anyOf(lessonIds).count(),
      db.cards.where('primaryLessonId').anyOf(lessonIds).primaryKeys(),
      db.lessonCards.where('lessonId').anyOf(lessonIds).toArray(),
    ]);
    return {
      notes,
      cards: new Set([...primaryCardIds, ...linkedCards.map((link) => link.cardId)]).size,
    };
  }, [lessonIdsKey]);

  const title =
    lessons.length > 0 && practiceNodes.length > 0
      ? `Delete ${countOf(totalSelected, 'item')}?`
      : lessons.length > 0
        ? lessons.length === 1
          ? `Delete ${lessons[0].name}?`
          : `Delete ${countOf(lessons.length, 'lesson')}?`
        : practiceNodes.length === 1
          ? `Delete ${practiceNodes[0].name}?`
          : `Delete ${activityCountLabel(practiceNodes.length)}?`;

  const confirmLabel =
    lessons.length > 0 && practiceNodes.length > 0
      ? `Delete ${countOf(totalSelected, 'item')}`
      : lessons.length > 0
        ? lessons.length === 1
          ? 'Delete lesson'
          : `Delete ${countOf(lessons.length, 'lesson')}`
        : practiceNodes.length === 1
          ? 'Delete activity'
          : `Delete ${activityCountLabel(practiceNodes.length)}`;

  const consequence = (() => {
    if (lessons.length === 0) {
      return practiceNodes.length === 1
        ? 'The activity will be removed from the path. The question set and attempts will remain.'
        : 'The activities will be removed from the path. Their question sets and attempts will remain.';
    }
    if (!counts) return '\u00a0';
    const lessonText = lessonsDeletionConsequence(lessons.length, counts.notes, counts.cards);
    if (practiceNodes.length === 0) return lessonText;
    return `${lessonText} Selected practice activities will be removed from the path while their question sets and attempts remain.`;
  })();

  async function confirm() {
    if (deletingRef.current || totalSelected === 0) return;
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
      const snapshot = await deleteLessonsWithSnapshot(lessonIds, { practiceNodeIds });
      onDeleted([...lessonIds, ...practiceNodeIds]);
      if (!snapshot) {
        releaseAssetGc();
        return;
      }
      const deletedLessonsCount = snapshot.lessons.length;
      const deletedPracticeCount = snapshot.questionSetPracticeNodes.length;
      const summary =
        deletedLessonsCount > 0 && practiceNodes.length > 0
          ? `${countOf(deletedLessonsCount + practiceNodes.length, 'item')} deleted.`
          : deletedLessonsCount > 0
            ? deletedLessonsCount === 1
              ? `${snapshot.lessons[0].name} deleted.`
              : `${countOf(deletedLessonsCount, 'lesson')} deleted.`
            : deletedPracticeCount === 1
              ? `${snapshot.questionSetPracticeNodes[0].name} removed.`
              : `${activityCountLabel(deletedPracticeCount)} removed.`;
      let restoring = false;
      notify(summary, 'neutral', {
        actionLabel: 'Undo',
        replaceKey: `lessons-delete-${allIdsKey}`,
        onAction: () => {
          restoring = true;
          restoreLessons(snapshot)
            .catch(() =>
              notify(
                totalSelected === 1
                  ? 'The item could not be restored.'
                  : 'The items could not be restored.',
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
          : totalSelected === 1
            ? 'Could not delete the selected item.'
            : 'Could not delete the selected items.',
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
          disabled={deleting || (lessons.length > 0 && !counts)}
        >
          {confirmLabel}
        </Button>
      </footer>
    </DialogPanel>,
    document.body,
  );
}
