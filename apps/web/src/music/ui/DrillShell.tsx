import { AnimatePresence, m, useIsPresent } from 'motion/react';
import { createPortal } from 'react-dom';
import { cardArrivalSpring, collapse, motionTransition } from '../../components/ui/motion';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { MusicTool } from './MusicTools';
import { ModuleSurface } from './ModuleSurface';
import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { CheckIcon, CloseIcon, PauseIcon, PlayIcon } from '../../components/ui/icons';

import { useMusicShortcuts } from './useMusicShortcuts';
import type { useDrillSession } from './useDrillSession';

export const PracticeTarget = createContext<HTMLElement | null>(null);

export type PracticeMode = 'fsrs' | 'timed';

interface DrillShellProps {
  title: string;
  subtitle: string;
  mode: PracticeMode;
  session: ReturnType<typeof useDrillSession>;
  onStart: () => void;
  startDisabled?: boolean;
  onFinishStudy?: () => void;
  controls?: ReactNode;
  instructions?: string;
  optionsKey?: string;
  stage: ReactNode;
  answerArea: ReactNode;
  history?: ReactNode;
  audioAction?: ReactNode;
}

export function ListenPrompt({
  children,
  playing = false,
}: {
  children: ReactNode;
  playing?: boolean;
}) {
  return (
    <div className="listen-prompt">
      <svg viewBox="0 0 360 76" aria-hidden="true" data-playing={playing}>
        {Array.from({ length: 72 }, (_, i) => {
          const h =
            2 +
            31 * Math.sin((i * Math.PI) / 72) * Math.abs(Math.cos(i * 0.18) * Math.sin(i * 1.37));
          return <path key={i} d={`M${i * 5 + 2} ${38 - h}v${2 * h}`} />;
        })}
      </svg>
      <p>{children}</p>
    </div>
  );
}

export function DrillShell({
  title,
  subtitle,
  mode,
  controls,
  instructions,
  stage,
  answerArea,
  history,
  audioAction,
  session,
  optionsKey = session.variant,
  onStart,
  startDisabled = false,
  onFinishStudy,
}: DrillShellProps) {
  const { sprint, feedback, advance, paused, setPaused } = session;
  const present = useIsPresent();
  const main = useContext(PracticeTarget);
  const options = useRef<HTMLDivElement>(null);
  const [speed] = useMotionSpeed();
  const multiplier = speedMultiplier(speed);
  const fade = motionTransition('feedback', multiplier);
  const arrival = { opacity: fade, y: cardArrivalSpring(multiplier) };
  const timed = mode === 'timed';
  const active = timed && sprint.phase === 'active';
  const summary = timed && sprint.phase === 'summary';
  const practising = session.active;
  useLayoutEffect(() => {
    if (practising) window.scrollTo({ top: 0, behavior: 'instant' });
    else if (!multiplier)
      options.current?.parentElement?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [practising, multiplier]);

  const review =
    history ??
    (session.mistakes.length > 0 && (
      <details className="sprint-mistakes">
        <summary>Mistakes ({session.mistakes.length})</summary>
        {session.mistakes.map((item, index) => (
          <details key={session.mistakes.length - index}>
            <summary>
              {item.title} · −{5 * item.attempts}
            </summary>
            {!item.done && <p>Unfinished when the round ended.</p>}
            {item.guesses.length > 0 && <p>You chose {item.guesses.join(', ')}.</p>}
            {item.example}
          </details>
        ))}
      </details>
    ));

  const previousOptions = useRef(optionsKey);
  useLayoutEffect(() => {
    if (previousOptions.current === optionsKey) return;
    previousOptions.current = optionsKey;
    if (practising && present) onStart();
  }, [optionsKey, practising, present, onStart]);

  function start() {
    if (startDisabled) return;
    session.start();
    onStart();
  }
  useMusicShortcuts(
    (event) => {
      if (
        event.key !== 'Enter' &&
        !((timed || session.retryForMastery || onFinishStudy) && event.key === ' ')
      )
        return;
      event.preventDefault();
      start();
    },
    { enabled: !practising && !session.modalOpen },
  );

  if (!practising) {
    return (
      <m.div
        ref={options}
        inert={!present}
        className="module-options"
        {...collapse(multiplier)}
        onAnimationComplete={() =>
          present &&
          options.current?.parentElement?.scrollIntoView({
            block: 'nearest',
            behavior: multiplier ? 'smooth' : 'instant',
          })
        }
      >
        <div className="setup-body">
          <div className="practice-controls">{instructions ?? controls}</div>
          {summary && (
            <div className="sprint-cover">
              <h2>{sprint.isNewBest ? 'New personal best' : 'Sprint complete'}</h2>
              <dl>
                <div>
                  <dt>Score</dt>
                  <dd>{sprint.score}</dd>
                </div>
                <div>
                  <dt>Right first time</dt>
                  <dd>
                    {sprint.correctCount}/{sprint.answered}
                  </dd>
                </div>
                <div>
                  <dt>Accuracy</dt>
                  <dd>
                    {sprint.answered
                      ? Math.round((100 * sprint.correctCount) / sprint.answered) + '%'
                      : '—'}
                  </dd>
                </div>
              </dl>
              {review}
            </div>
          )}
          {timed && (
            <details className="sprint-rules">
              <summary>
                {sprint.durationSec}s <span className="hidden sm:inline">sprint </span>rules
              </summary>
              <p>Correct +10, wrong −5.</p>
            </details>
          )}
          <Button
            className="relative isolate"
            variant="primary"
            size="lg"
            disabled={startDisabled}
            onClick={start}
          >
            <ModuleSurface />
            <PlayIcon width={16} />
            {summary ? 'Try again' : timed ? 'Start sprint' : 'Start'}
          </Button>
        </div>
      </m.div>
    );
  }

  if (!main || !present) return null;
  return createPortal(
    <section className="practice">
      <header className="practice-heading">
        <h1>
          <span className="sr-only">{title}. </span>
          {subtitle}
        </h1>
        {onFinishStudy && !active && (
          <Button variant="secondary" onClick={onFinishStudy}>
            Finish practice
          </Button>
        )}
        {active ? (
          <Button onClick={sprint.end}>End sprint</Button>
        ) : (
          controls && (
            <MusicTool
              label="Change options"
              open={session.optionsOpen}
              onChange={session.setOptionsOpen}
            >
              <div className="practice-controls drill-options">{controls}</div>
            </MusicTool>
          )
        )}
      </header>
      {active && (
        <div className="practice-controls">
          <strong className="w-12 tabular-nums">{sprint.secondsLeft}s</strong>
          <ProgressBar
            className="flex-1"
            value={sprint.secondsLeft / sprint.durationSec}
            height={7}
            label="Time remaining"
            variant={sprint.secondsLeft <= 10 ? 'warning' : 'accent'}
          />
          <span>
            Best <strong>{session.best}</strong>
          </span>
          <span>
            Score <strong>{sprint.score}</strong>
          </span>
          <span>
            Streak <strong>{sprint.streak}</strong>
          </span>
        </div>
      )}
      <div className="practice-desk">
        <ModuleSurface desk />
        <AnimatePresence mode="popLayout">
          <m.div
            key={session.questionIndex}
            className="practice-stage"
            initial={multiplier ? { opacity: 0, y: 12 } : false}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: multiplier ? -8 : 0, pointerEvents: 'none' }}
            transition={arrival}
          >
            {stage}
          </m.div>
        </AnimatePresence>
        <div className="audio-controls">{audioAction}</div>
        <m.div
          className="answers"
          initial={multiplier ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={fade}
        >
          {answerArea}
        </m.div>
      </div>
      <footer className="practice-feedback" aria-live="polite">
        <AnimatePresence>
          {feedback && (
            <m.div
              key="result"
              className="practice-result"
              initial={multiplier ? { opacity: 0, y: 6 } : false}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: multiplier ? -6 : 0, pointerEvents: 'none' }}
              transition={arrival}
            >
              <div className={feedback.correct ? 'text-positive' : 'text-negative'}>
                <strong>
                  {feedback.correct ? <CheckIcon /> : <CloseIcon />}
                  {feedback.summary}
                </strong>
                {feedback.detail && <p>{feedback.detail}</p>}
              </div>
              {!timed && session.locked && (
                <div className="flex shrink-0 gap-2">
                  <Button variant="ghost" onClick={() => setPaused(!paused)}>
                    {paused ? <PlayIcon /> : <PauseIcon />}
                    {paused ? 'Resume' : 'Pause'}
                  </Button>
                  <Button variant="primary" onClick={() => void advance()}>
                    Continue
                  </Button>
                </div>
              )}
            </m.div>
          )}
        </AnimatePresence>
      </footer>
      {review}
    </section>,
    main,
  );
}
