import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { LazyMotion, m as motion } from 'motion/react';
import { FlipCard } from '../../pages/learn/FlipCard';
import { StudyControls } from '../../pages/learn/StudyControls';
import { speedMultiplier, useMotionSpeed, type MotionSpeed } from '../../state/motionSpeed';
import { SegmentedPills } from '../ui/SegmentedPills';
import { stepSwapTiming } from '../ui/StepSwap';
import { QuestionSetPreview } from '../question-sets/QuestionSetPreview';
import { osmosisCard, osmosisPaper } from './practiceExample';
import '../question-sets/question-sets.css';

const loadMotionFeatures = () => import('../../motionFeatures').then((module) => module.default);

const modes = [
  { value: 'flashcard', label: 'Flashcard' },
  { value: 'exam', label: 'Exam question' },
] as const;

function FlashcardExample({ speed, m }: { speed: MotionSpeed; m: number }) {
  const [revealed, setRevealed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const phase = revealed ? 'answer' : 'question';
  const showAnswer = () => setRevealed(true);
  const showQuestion = () => setRevealed(false);
  return (
    <>
      <FlipCard
        card={osmosisCard}
        revealed={revealed}
        phase={phase}
        motionSpeed={speed}
        motionMultiplier={m}
        mode="simple"
        answerStrictness="lenient"
        menuOpen={false}
        editing={false}
        hintsOpen={false}
        allowGradingGestures={false}
        onReveal={showAnswer}
        onHide={showQuestion}
        onAnswer={showQuestion}
      />
      <StudyControls
        phase={phase}
        isTypingCard={false}
        isTouchMode={false}
        gradingMode="silent"
        typedAnswer=""
        typingInputRef={input}
        onTypedAnswer={() => {}}
        onReveal={showAnswer}
        onAnswer={showQuestion}
        m={m}
      />
    </>
  );
}

function ExamplePane({
  active,
  offset,
  m,
  children,
}: {
  active: boolean;
  offset: number;
  m: number;
  children: ReactNode;
}) {
  const transition = stepSwapTiming(m);
  return (
    <motion.div
      inert={!active}
      initial={false}
      animate={{ opacity: active ? 1 : 0, x: active || m === 0 ? 0 : offset }}
      transition={transition}
      style={{ transitionDuration: `${transition.duration}s` }}
    >
      {children}
    </motion.div>
  );
}

export default function LandingPractice({ onReady }: { onReady: () => void }) {
  const [mode, setMode] = useState<(typeof modes)[number]['value']>('flashcard');
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const exam = mode === 'exam';
  useLayoutEffect(onReady, [onReady]);
  return (
    <LazyMotion features={loadMotionFeatures}>
      <SegmentedPills
        className="landing-modes"
        label="Practice example"
        value={mode}
        options={modes}
        motionMultiplier={m}
        onChange={setMode}
      />
      <div className="landing-examples">
        <ExamplePane active={!exam} offset={-18} m={m}>
          <div className="landing-flashcard">
            <FlashcardExample speed={speed} m={m} />
          </div>
        </ExamplePane>
        <ExamplePane active={exam} offset={18} m={m}>
          <QuestionSetPreview content={osmosisPaper} singleQuestionDemo />
        </ExamplePane>
      </div>
    </LazyMotion>
  );
}
