import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, m as motion } from 'motion/react';
import type { Card, Grade, Occlusion } from '@lacuna/core/db/types';
import { speedMultiplier, type MotionSpeed } from '../../state/motionSpeed';
import type { AnswerStrictness } from '../../state/answerStrictness';
import { cn } from '../../components/ui/cn';
import type { LearnModeType, Phase } from './types';
import { isAudioCardFront } from '../../media/audio';
import { StudyCardFace } from './StudyCardFace';
import type { TypedAnswerJudgement } from '../../components/markdown/typedAnswerFeedback';
import { CardSizeMeasurements, useStableCardHeight } from './useStableCardHeight';
import { useCardGestures } from './useCardGestures';
import { SwipeCue } from './SwipeCue';

// One quiet surface in every mode and phase: no outline and no tinted halo.
const CARD_SURFACE_CLASS =
  'border-transparent shadow-[0_1px_2px_hsl(var(--ink)/0.05),0_16px_40px_-28px_hsl(var(--ink)/0.22)]';

/**
 * A card that flips vertically to reveal its answer, and responds to touch and mouse
 * gestures: tap to flip, swipe left for No, swipe right for Yes. The swipe interaction
 * follows the finger directly, with a compact outcome cue. Accepted swipes retain
 * their direction and leave the viewport before handing over to the next card.
 */
export function FlipCard({
  card,
  promptId,
  revealed,
  motionSpeed,
  motionMultiplier,
  phase,
  isTouchMode = false,
  menuOpen,
  editing,
  hintsOpen,
  onReveal,
  onHide,
  allowGradingGestures = true,
  onAnswer,
  typedAnswer,
  typedJudgement,
  isTypingCard,
  mode: _mode,
  isLinesModeCard,
  hintStep,
  onRevealHint,
  hintAffectsScheduling,
  answerStrictness,
  lessonRequiresCorrectSpelling,
  occlusion,
  occlusionAnswerText,
}: {
  card: Card;
  /** A recognition prompt has the ordinary card surface but no reveal action. */
  promptId?: string;
  revealed: boolean;
  motionSpeed: MotionSpeed;
  motionMultiplier?: number;
  phase: Phase;
  isTouchMode?: boolean;
  menuOpen: boolean;
  editing: boolean;
  hintsOpen: boolean;
  onReveal: () => void;
  onHide: () => void;
  allowGradingGestures?: boolean;
  onAnswer: (input: boolean | Grade, source?: 'touch' | 'keyboard', velocity?: number) => void;
  typedAnswer?: string;
  typedJudgement?: TypedAnswerJudgement;
  isTypingCard?: boolean;
  mode: LearnModeType;
  isLinesModeCard?: boolean;
  hintStep?: 0 | 1 | 2;
  onRevealHint?: () => void;
  hintAffectsScheduling?: boolean;
  lessonRequiresCorrectSpelling?: boolean;
  answerStrictness: AnswerStrictness;
  /** The owning Occlusion for an occlusion-generated card, resolved by useLearnSession. */
  occlusion?: Occlusion;
  /** The resolved typed-mode answer for an occlusion-generated card (§6.5); undefined
   *  when typed mode is not offered for it. */
  occlusionAnswerText?: string;
}) {
  const m = motionMultiplier ?? speedMultiplier(motionSpeed);
  const isTyping = Boolean(isTypingCard);
  const staticFace = promptId !== undefined || phase === 'finished';
  const audioCard = isAudioCardFront(card.front);
  const [showAudioFront, setShowAudioFront] = useState(false);
  const activate = useRef(() => {});
  const gestures = useCardGestures({
    phase,
    blocked: menuOpen || editing || hintsOpen,
    allowGrading: allowGradingGestures,
    multiplier: m,
    onTap: useCallback(() => activate.current(), []),
    onAnswer,
  });
  const { containerRef } = gestures;

  const replayAudio = useCallback(() => {
    if (!audioCard || phase !== 'answer') return;
    if (!showAudioFront) {
      setShowAudioFront(true);
      return;
    }
    const player = containerRef.current?.querySelector('audio');
    if (player) {
      player.currentTime = 0;
      void player.play().catch(() => {});
    }
  }, [audioCard, phase, showAudioFront, containerRef]);

  const activateFace = useCallback(() => {
    if (phase === 'question') onReveal();
    else if (phase === 'answer') {
      // In Touch Mode the answer face is the way back to the question. The replay
      // control can still show the audio face without leaving the answer phase.
      if (audioCard && (!isTouchMode || showAudioFront)) setShowAudioFront((visible) => !visible);
      else onHide();
    }
  }, [phase, audioCard, isTouchMode, showAudioFront, onReveal, onHide]);

  useLayoutEffect(() => {
    activate.current = activateFace;
  }, [activateFace]);

  useEffect(() => {
    if (phase === 'question') setShowAudioFront(false);
  }, [card.id, phase]);

  useEffect(() => {
    const onReplayKey = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.key.toLowerCase() !== 'r' ||
        !audioCard ||
        phase !== 'answer'
      )
        return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      )
        return;
      if (menuOpen || editing || hintsOpen) return;
      event.preventDefault();
      replayAudio();
    };
    window.addEventListener('keydown', onReplayKey);
    return () => window.removeEventListener('keydown', onReplayKey);
  }, [audioCard, phase, menuOpen, editing, hintsOpen, replayAudio]);

  const displayedFront = !revealed || (phase !== 'finished' && showAudioFront);
  const surfaceClassName =
    'study-card-surface flex min-h-[12rem] flex-col items-center justify-center rounded-3xl border bg-surface px-6 py-10 md:min-h-[14rem] md:px-12 md:py-14';

  const { height: stableHeight, frontRef, backRef } = useStableCardHeight();
  const face = (side: 'front' | 'back', measuring = false) => (
    <StudyCardFace
      card={card}
      side={side}
      promptId={side === 'front' && !measuring ? promptId : undefined}
      audioCard={audioCard && phase !== 'finished'}
      audioAutoplay={audioCard && side === 'front'}
      isLinesModeCard={isLinesModeCard}
      hintStep={hintStep}
      hintAffectsScheduling={hintAffectsScheduling}
      isTyping={isTyping}
      typedAnswer={typedAnswer}
      typedJudgement={typedJudgement}
      answerStrictness={answerStrictness}
      lessonRequiresCorrectSpelling={lessonRequiresCorrectSpelling}
      occlusion={occlusion}
      occlusionAnswerText={occlusionAnswerText}
      motionMultiplier={m}
      measuring={measuring}
      onReplayAudio={replayAudio}
      onRevealHint={() => onRevealHint?.()}
    />
  );

  return (
    <div
      className="study-flip-card flex flex-1 items-center justify-center"
      style={{ perspective: '1600px' }}
    >
      <div
        ref={containerRef}
        role={staticFace ? undefined : 'button'}
        data-press="none"
        data-study-reveal-only={!staticFace && !allowGradingGestures ? true : undefined}
        tabIndex={staticFace ? undefined : 0}
        aria-label={
          staticFace
            ? undefined
            : displayedFront
              ? revealed
                ? 'Show answer again'
                : 'Show answer'
              : 'Hide answer'
        }
        className={cn('relative w-full', !staticFace && 'cursor-pointer')}
        style={{ transformStyle: 'preserve-3d', touchAction: 'pan-y' }}
        {...gestures.handlers}
        onPointerDown={staticFace ? undefined : gestures.handlers.onPointerDown}
        onKeyDown={(event) => {
          if (
            event.target !== event.currentTarget ||
            staticFace ||
            gestures.committed.current ||
            !gestures.isPresent
          )
            return;
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          event.stopPropagation();
          activateFace();
        }}
      >
        <CardSizeMeasurements
          front={face('front', true)}
          back={face('back', true)}
          surfaceClassName={surfaceClassName}
          frontRef={frontRef}
          backRef={backRef}
        />

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={displayedFront ? 'front' : 'back'}
            initial={m > 0 ? { rotateX: -92, opacity: 0, scale: 0.97 } : false}
            animate={m > 0 ? { rotateX: 0, opacity: 1, scale: 1 } : undefined}
            exit={m > 0 ? { rotateX: 92, opacity: 0, scale: 0.97 } : undefined}
            transition={{
              duration: 0.28 * m,
              ease: [0.16, 1, 0.3, 1],
            }}
            style={{
              transformOrigin: 'center center',
              x: gestures.ownsX ? gestures.x : undefined,
              height: stableHeight,
              minHeight:
                stableHeight === undefined
                  ? undefined
                  : `min(${stableHeight}px, var(--study-card-max-height, ${stableHeight}px))`,
            }}
            className={cn('relative z-10 ' + surfaceClassName, CARD_SURFACE_CLASS)}
          >
            {/* Keep drag feedback attached to the card throughout the throw. */}
            <SwipeCue hint={gestures.hint} opacity={gestures.opacity} />
            {face(displayedFront ? 'front' : 'back')}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
