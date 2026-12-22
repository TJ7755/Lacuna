import { useCallback, useContext, useEffect, useRef, useState, type PointerEvent } from 'react';
import { animate, useIsPresent, useMotionValue, useTransform } from 'motion/react';
import type { Grade } from '@lacuna/core/db/types';
import { scaledSpring } from '../../components/ui/motion';
import { hapticMedium } from '../../utils/haptic';
import { StudyCardMotionContext } from './studyCardMotion';
import type { Phase } from './types';

const SWIPE_THRESHOLD = 60;

/** Tap to turn, swipe left for No and right for Yes. The card follows the finger directly. */
export function useCardGestures({
  phase,
  blocked,
  allowGrading,
  multiplier: m,
  onTap,
  onAnswer,
}: {
  phase: Phase;
  /** An overlay is open, so the card behind it does not move. */
  blocked: boolean;
  allowGrading: boolean;
  multiplier: number;
  onTap: () => void;
  onAnswer: (input: boolean | Grade, source?: 'touch' | 'keyboard', velocity?: number) => void;
}) {
  const [hint, setHint] = useState<'left' | 'right' | null>(null);
  const swipeRef = useRef({
    x: 0,
    startX: 0,
    startY: 0,
    startOffset: 0,
    pointerId: 0,
    dragging: false,
    axis: null as 'x' | 'y' | null,
  });
  const selectionLenRef = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const isPresent = useIsPresent();
  const committed = useRef(false);

  // Follow the pointer without spring lag; only an abandoned swipe springs back.
  const localX = useMotionValue(0);
  const sharedX = useContext(StudyCardMotionContext);
  const x = sharedX ?? localX;
  // Motion owns the continuous drag. React only changes which cue is shown.
  const opacity = useTransform(x, (offset) => Math.min(1, Math.abs(offset) / SWIPE_THRESHOLD));
  const reset = useCallback(() => {
    if (m === 0) x.jump(0);
    // Critically damped like the study controls' springs: snappy, settling without bounce.
    else animate(x, 0, scaledSpring(m, 480, 2 * Math.sqrt(480)));
    setHint(null);
  }, [m, x]);
  useEffect(() => () => x.stop(), [x]);

  const onPointerDown = useCallback(
    (e: PointerEvent) => {
      if (e.button > 0 || swipeRef.current.dragging || committed.current || !isPresent) return;
      if ((e.target as Element).closest('audio, button, input, textarea, a')) return;
      if (blocked) return;
      x.stop();
      swipeRef.current = {
        x: x.get(),
        startOffset: x.get(),
        startX: e.clientX,
        startY: e.clientY,
        dragging: true,
        pointerId: e.pointerId,
        axis: null,
      };
      selectionLenRef.current = window.getSelection()?.toString().length ?? 0;
      containerRef.current?.setPointerCapture?.(e.pointerId);
      setHint(null);
    },
    [blocked, isPresent, x],
  );

  const onPointerMove = useCallback(
    (e: PointerEvent) => {
      if (!swipeRef.current.dragging || e.pointerId !== swipeRef.current.pointerId) return;
      const dx = e.clientX - swipeRef.current.startX;
      const dy = e.clientY - swipeRef.current.startY;
      // Decide whether this is a horizontal swipe or a vertical scroll.
      // Swipe-to-grade is only enabled during the answer phase, matching keyboard shortcuts.
      if (!swipeRef.current.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 8) {
        swipeRef.current.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      }
      if (!allowGrading || swipeRef.current.axis !== 'x' || phase !== 'answer') return;
      const offset = swipeRef.current.startOffset + dx;
      swipeRef.current.x = offset;
      x.set(offset);
      setHint(
        offset < -SWIPE_THRESHOLD / 2 ? 'left' : offset > SWIPE_THRESHOLD / 2 ? 'right' : null,
      );
    },
    [allowGrading, phase, x],
  );

  const onPointerUp = useCallback(
    (e: PointerEvent) => {
      if (!swipeRef.current.dragging || e.pointerId !== swipeRef.current.pointerId) return;
      containerRef.current?.releasePointerCapture?.(e.pointerId);
      swipeRef.current.dragging = false;
      const dx = swipeRef.current.x;
      const axis = swipeRef.current.axis;
      swipeRef.current.axis = null;
      const velocity = x.getVelocity();
      if (axis) {
        const flick = Math.abs(dx) > 12 && Math.abs(velocity) > 650 && dx * velocity > 0;
        if (
          allowGrading &&
          axis === 'x' &&
          (Math.abs(dx) > SWIPE_THRESHOLD || flick) &&
          phase === 'answer'
        ) {
          committed.current = true;
          hapticMedium();
          // The shared transition carries swipe, button and keyboard grades away.
          void onAnswer(dx > 0, 'touch', velocity);
        } else {
          reset();
        }
      } else {
        // It was a tap/click — turn the card unless the user selected text.
        const selection = window.getSelection();
        const selectionNow = selection?.toString().length ?? 0;
        const selectionGrew = selectionNow > selectionLenRef.current;
        const isInsideCard =
          selection && containerRef.current
            ? containerRef.current.contains(selection.anchorNode)
            : false;
        reset();
        if (!selectionGrew || !isInsideCard) onTap();
      }
    },
    [allowGrading, phase, onTap, onAnswer, reset, x],
  );

  const onPointerCancel = useCallback(
    (e: PointerEvent) => {
      if (committed.current || e.pointerId !== swipeRef.current.pointerId) return;
      containerRef.current?.releasePointerCapture?.(e.pointerId);
      swipeRef.current.dragging = false;
      swipeRef.current.axis = null;
      reset();
    },
    [reset],
  );

  // Safety net: clear any lingering swipe state when the card turns back to its question.
  useEffect(() => {
    if (phase === 'question' && isPresent) {
      committed.current = false;
      x.jump(0);
      setHint(null);
    }
  }, [phase, isPresent, x]);

  return {
    containerRef,
    committed,
    isPresent,
    hint,
    x,
    ownsX: sharedX === null,
    opacity,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
  };
}
