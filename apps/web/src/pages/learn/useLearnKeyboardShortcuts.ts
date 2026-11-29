import { useEffect } from 'react';
import type { Card, Grade } from '@lacuna/core/db/types';
import { keyMatches, type ShortcutBindings } from '../../state/shortcutBindings';
import type { GradingMode } from '../../state/gradingMode';
import type { Phase } from './types';

export interface UseLearnKeyboardShortcutsParams {
  phase: Phase;
  reveal: () => void;
  hide: () => void;
  cardDeparting: boolean;
  answer: (input: boolean | Grade, source?: 'touch' | 'keyboard') => void;
  canUndo: boolean;
  isLinesModeCard: boolean;
  hintStep: 0 | 1 | 2;
  setHintStep: (updater: (step: 0 | 1 | 2) => 0 | 1 | 2) => void;
  undoLast: () => void;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  editing: boolean;
  current: Card | null;
  automaticGrading: boolean;
  /** Suppresses the classic reveal/grade shortcuts — true for a machine-marked
   *  item (its own study face owns submission) and for one whose payload this
   *  client can't render at all (UnknownItemFace). */
  suppressClassicGrading: boolean;
  /** An introductory answer can still be revealed or hidden without self-grading. */
  allowRevealWhenGradingSuppressed?: boolean;
  canEditCurrent?: boolean;
  openEdit: () => void;
  hintsOpen: boolean;
  setHintsOpen: (open: boolean) => void;
  gradingMode: GradingMode;
  bindings: ShortcutBindings;
  m: number;
  focusMode: boolean;
  setFocusMode: (value: boolean | ((value: boolean) => boolean)) => void;
  setFocusChromeVisible: (visible: boolean) => void;
}

/**
 * Learn mode's global keyboard shortcuts (see the effect body below for the exact
 * key -> action map).
 *
 * Keyboard shortcuts:
 *   Space flips the card. ArrowUp reveals and ArrowDown hides the answer.
 *   answer - Enter confirms Yes or Good when self-grading is available.
 *            Silent mode also uses Y/N or ArrowRight/ArrowLeft, manual mode uses 1-4.
 *   any time - E edits the current card; U undoes the last answer (when available).
 */
export function useLearnKeyboardShortcuts({
  phase,
  reveal,
  hide,
  cardDeparting,
  answer,
  canUndo,
  isLinesModeCard,
  hintStep,
  setHintStep,
  undoLast,
  menuOpen,
  setMenuOpen,
  editing,
  current,
  automaticGrading,
  suppressClassicGrading,
  allowRevealWhenGradingSuppressed = false,
  canEditCurrent = true,
  openEdit,
  hintsOpen,
  setHintsOpen,
  gradingMode,
  bindings,
  m,
  focusMode,
  setFocusMode,
  setFocusChromeVisible,
}: UseLearnKeyboardShortcutsParams) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.repeat ||
        e.defaultPrevented ||
        e.isComposing ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        editing
      )
        return;
      // While the user is typing into any input, textarea, select, or content-editable
      // element, card shortcuts stay inert so keystrokes don't accidentally grade.
      const target = e.target as HTMLElement | null;
      const choiceRadio =
        target instanceof HTMLElement && target.matches('[data-study-choices] input[type="radio"]');
      if (
        target &&
        ((target.tagName === 'INPUT' && !choiceRadio) ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      // The help overlay only listens for its configured key / Escape to close itself.
      if (hintsOpen) {
        if (keyMatches(e, bindings.help) || e.key === 'Escape') {
          e.preventDefault();
          setHintsOpen(false);
        }
        return;
      }
      if (menuOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setMenuOpen(false);
        }
        return;
      }
      if (target instanceof HTMLElement) {
        if (target.closest('[role="dialog"], [role="menu"]')) return;
        if (
          (e.key === ' ' || e.key === 'Enter') &&
          target.closest('button, a, select, [role="button"]')
        )
          return;
      }
      if (focusMode && e.key === 'Escape') {
        e.preventDefault();
        setFocusMode(false);
        setFocusChromeVisible(false);
        return;
      }
      if (keyMatches(e, bindings.help)) {
        e.preventDefault();
        setHintsOpen(true);
        return;
      }
      if (e.key === 'h' && phase === 'question' && isLinesModeCard && hintStep < 2) {
        e.preventDefault();
        setHintStep((s) => (s < 2 ? ((s + 1) as 1 | 2) : s));
        return;
      }
      if (keyMatches(e, bindings.focus)) {
        e.preventDefault();
        setFocusMode((v) => !v);
        return;
      }
      if (
        canEditCurrent &&
        keyMatches(e, bindings.edit) &&
        current &&
        current.sequenceItemId === undefined &&
        current.occlusionRegionId === undefined &&
        (phase === 'question' || phase === 'answer')
      ) {
        e.preventDefault();
        openEdit();
        return;
      }
      if (keyMatches(e, bindings.undo) && canUndo) {
        e.preventDefault();
        void undoLast();
        return;
      }
      if (suppressClassicGrading && !allowRevealWhenGradingSuppressed) return;
      if (phase === 'question' && (keyMatches(e, bindings.reveal) || e.code === 'ArrowUp')) {
        e.preventDefault();
        reveal();
      } else if (phase === 'answer') {
        const gradeBindings =
          gradingMode === 'manual'
            ? [bindings.again, bindings.hard, bindings.good, bindings.easy]
            : [bindings.yes, bindings.no];
        const flipWithSpace =
          e.code === 'Space' &&
          (suppressClassicGrading || !gradeBindings.some((binding) => keyMatches(e, binding)));
        if (e.code === 'ArrowDown' || flipWithSpace) {
          e.preventDefault();
          if (!cardDeparting) hide();
          return;
        }
        if (suppressClassicGrading) return;
        if (gradingMode === 'manual') {
          if (keyMatches(e, bindings.again)) {
            e.preventDefault();
            void answer(1);
          } else if (keyMatches(e, bindings.hard)) {
            e.preventDefault();
            void answer(2);
          } else if (keyMatches(e, bindings.good)) {
            e.preventDefault();
            void answer(3);
          } else if (keyMatches(e, bindings.easy)) {
            e.preventDefault();
            void answer(4);
          } else if (e.key === 'Enter' && !automaticGrading) {
            e.preventDefault();
            void answer(3);
          }
        } else if (keyMatches(e, bindings.yes) || e.code === 'ArrowRight') {
          e.preventDefault();
          void answer(true);
        } else if (keyMatches(e, bindings.no) || e.code === 'ArrowLeft') {
          e.preventDefault();
          void answer(false);
        } else if (e.key === 'Enter' && !automaticGrading) {
          e.preventDefault();
          void answer(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    phase,
    reveal,
    hide,
    cardDeparting,
    answer,
    canUndo,
    isLinesModeCard,
    hintStep,
    setHintStep,
    undoLast,
    menuOpen,
    setMenuOpen,
    editing,
    current,
    automaticGrading,
    suppressClassicGrading,
    allowRevealWhenGradingSuppressed,
    canEditCurrent,
    openEdit,
    hintsOpen,
    setHintsOpen,
    gradingMode,
    bindings,
    m,
    focusMode,
    setFocusMode,
    setFocusChromeVisible,
  ]);
}
