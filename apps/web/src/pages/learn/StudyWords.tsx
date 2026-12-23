import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { m as motion } from 'motion/react';
import type { Card, Grade, Occlusion } from '@lacuna/core/db/types';
import { isAudioCardFront } from '../../media/audio';
import type { AnswerStrictness } from '../../state/answerStrictness';
import type { TypedAnswerJudgement } from '../../components/markdown/typedAnswerFeedback';
import { StudyCardFace } from './StudyCardFace';
import { SwipeCue } from './SwipeCue';
import { useCardGestures } from './useCardGestures';
import type { Phase } from './types';
import {
  isLift,
  liftTypedAnswer,
  settleTypedAnswer,
  submittedLine,
  typedWords,
  type TypedWord,
} from './typedAnswerMotion';

/** How long the question reads, ignoring markup, so long ones are set smaller. */
function lengthOf(front: string): 'medium' | 'long' | undefined {
  const { length } = front.replace(/!\[[^\]]*\]\([^)]*\)|[*_`#$\\{}]/g, '');
  return length > 260 ? 'long' : length > 110 ? 'medium' : undefined;
}

/**
 * The card as words on the page. The question stays where it is and the answer appears under
 * it; a gap or a masked diagram fills in place instead.
 */
export function StudyWords({
  card,
  promptId,
  revealed,
  phase,
  multiplier: m,
  menuOpen,
  editing,
  hintsOpen,
  onReveal,
  onHide,
  allowGradingGestures = true,
  onAnswer,
  typedAnswer,
  typedJudgement,
  isTypingCard = false,
  asking = false,
  askedFrom,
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
  /** A recognition prompt has the ordinary words but no reveal action. */
  promptId?: string;
  revealed: boolean;
  phase: Phase;
  multiplier: number;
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
  /** The typed answer waits under the question while AI marking is asked about. */
  asking?: boolean;
  askedFrom?: DOMRect;
  isLinesModeCard?: boolean;
  hintStep?: 0 | 1 | 2;
  onRevealHint?: () => void;
  hintAffectsScheduling?: boolean;
  answerStrictness: AnswerStrictness;
  lessonRequiresCorrectSpelling?: boolean;
  occlusion?: Occlusion;
  occlusionAnswerText?: string;
}) {
  const inPlace =
    card.type === 'cloze' || (card.occlusionRegionId !== undefined && occlusion !== undefined);
  const audioCard = isAudioCardFront(card.front);
  const blocked = menuOpen || editing || hintsOpen;
  const fixed = promptId !== undefined || phase === 'finished';
  const turn = useCallback(() => {
    if (fixed) return;
    if (phase === 'question') onReveal();
    else if (phase === 'answer') onHide();
  }, [fixed, phase, onReveal, onHide]);
  const { containerRef, handlers, hint, opacity } = useCardGestures({
    phase,
    blocked,
    allowGrading: allowGradingGestures,
    multiplier: m,
    onTap: turn,
    onAnswer,
  });

  const replayAudio = useCallback(() => {
    const player = containerRef.current?.querySelector('audio');
    if (!player) return;
    player.currentTime = 0;
    void player.play().catch(() => {});
  }, [containerRef]);
  useEffect(() => {
    if (!audioCard || blocked) return;
    const onKey = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.key.toLowerCase() !== 'r' ||
        (event.target instanceof HTMLElement &&
          event.target.closest('input, textarea, [contenteditable]'))
      )
        return;
      event.preventDefault();
      replayAudio();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [audioCard, blocked, replayAudio]);

  const wasRevealed = useRef(revealed);
  const marking = typedJudgement?.state;
  const readWords = useRef<TypedWord[]>([]);
  useLayoutEffect(() => {
    const arrived = revealed && !wasRevealed.current;
    wasRevealed.current = revealed;
    if (!revealed || !typedAnswer?.trim()) return;
    const answer = containerRef.current?.querySelector('.study-answer');
    const submitted = submittedLine(answer);
    // Place the words at rest, before the lift moves them.
    if (submitted && marking !== 'judged' && !submitted.getAnimations().some(isLift))
      readWords.current = typedWords(submitted);
    const box = document.getElementById('study-typed-answer')?.getBoundingClientRect();
    const line = submitted ?? answer?.querySelector<HTMLElement>('[data-study-face]');
    if (arrived && box && line) liftTypedAnswer(line, box, m);
  }, [revealed, typedAnswer, marking, m, containerRef]);
  useLayoutEffect(() => {
    if (marking !== 'judged') return;
    const from = readWords.current;
    readWords.current = [];
    const said = containerRef.current?.querySelector<HTMLElement>('[data-typed-answer]');
    if (from.length && said) return settleTypedAnswer(said, from, m);
  }, [marking, m, containerRef]);

  const [asked, setAsked] = useState(false);
  if (asking && !asked) setAsked(true);
  useLayoutEffect(() => {
    const line = containerRef.current?.querySelector<HTMLElement>('.study-asked');
    if (asking && askedFrom && line) liftTypedAnswer(line, askedFrom, m);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it is asked
  }, [asking]);

  const length = useMemo(() => lengthOf(card.front), [card.front]);
  const face = (side: 'front' | 'back') => (
    <StudyCardFace
      card={card}
      side={side}
      promptId={side === 'front' ? promptId : undefined}
      // The player stays beside the question, so the answer needs no control to bring it back.
      audioCard={false}
      audioAutoplay={audioCard && side === 'front'}
      isLinesModeCard={isLinesModeCard}
      hintStep={hintStep}
      hintAffectsScheduling={hintAffectsScheduling}
      isTyping={isTypingCard}
      typedAnswer={typedAnswer}
      typedJudgement={typedJudgement}
      answerStrictness={answerStrictness}
      lessonRequiresCorrectSpelling={lessonRequiresCorrectSpelling}
      occlusion={occlusion}
      occlusionAnswerText={occlusionAnswerText}
      motionMultiplier={m}
      onReplayAudio={replayAudio}
      onRevealHint={() => onRevealHint?.()}
    />
  );

  return (
    <div ref={containerRef} className="relative" style={{ touchAction: 'pan-y' }} {...handlers}>
      <motion.div className="absolute inset-x-0 -top-9">
        <SwipeCue hint={hint} opacity={opacity} />
      </motion.div>
      <div className="study-question" data-study-question data-length={length}>
        {face(inPlace && revealed ? 'back' : 'front')}
      </div>
      {asking && <p className="study-asked">{typedAnswer?.trim()}</p>}
      {!inPlace && revealed && (
        <div className="study-answer" data-asked={asked || undefined}>
          {face('back')}
        </div>
      )}
    </div>
  );
}
