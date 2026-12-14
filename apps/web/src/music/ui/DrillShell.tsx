import type { ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { CheckIcon, CloseIcon, PauseIcon, PlayIcon } from '../../components/ui/icons';
import { ModeSwitch } from './ModeSwitch';
import { useMusicShortcuts } from './useMusicShortcuts';
import type { useDrillSession } from './useDrillSession';

export type PracticeMode = 'fsrs' | 'timed';

interface DrillShellProps {
  title: string;
  subtitle: string;
  mode: PracticeMode;
  session: ReturnType<typeof useDrillSession>;
  onStart: () => void;
  controls: ReactNode;
  stage: ReactNode;
  answerArea: ReactNode;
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
  stage,
  answerArea,
  audioAction,
  session,
  onStart,
}: DrillShellProps) {
  const { sprint, feedback, advance, paused, setPaused, changeMode } = session;
  const timed = mode === 'timed';
  const active = timed && sprint.phase === 'active';
  const summary = timed && sprint.phase === 'summary';
  const practising = session.active;
  useMusicShortcuts(
    (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      onStart();
    },
    { enabled: !practising && !session.modalOpen },
  );
  return (
    <section className="practice">
      <header className="practice-heading">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        {active ? (
          <Button onClick={sprint.end}>End sprint</Button>
        ) : (
          <ModeSwitch mode={mode} onChange={changeMode} />
        )}
      </header>

      <div className="practice-controls">
        {active ? (
          <>
            <strong className="w-12 tabular-nums">{sprint.secondsLeft}s</strong>
            <ProgressBar
              className="flex-1"
              value={sprint.secondsLeft / sprint.durationSec}
              height={7}
              label="Time remaining"
              variant={sprint.secondsLeft <= 10 ? 'warning' : 'accent'}
            />
            <span>
              Score <strong>{sprint.score}</strong>
            </span>
            <span>
              Streak <strong>{sprint.streak}</strong>
            </span>
          </>
        ) : (
          controls
        )}
      </div>

      <div className="practice-desk">
        {practising ? (
          <>
            <div className="practice-stage">{stage}</div>
            <div className="audio-controls">{audioAction}</div>
            <div className="answers">{answerArea}</div>
          </>
        ) : (
          <div className="sprint-cover">
            <h2>
              {summary
                ? sprint.isNewBest
                  ? 'New personal best'
                  : 'Sprint complete'
                : `${sprint.durationSec}-second sprint`}
            </h2>
            {summary ? (
              <dl>
                <div>
                  <dt>Score</dt>
                  <dd>{sprint.score}</dd>
                </div>
                <div>
                  <dt>Correct</dt>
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
            ) : (
              <p>
                Earn 10 points for each correct answer and a bonus for consecutive correct answers.
                A mistake costs 5 points.
              </p>
            )}
            <Button variant="primary" size="lg" onClick={onStart}>
              <PlayIcon />
              {summary ? 'Try again' : 'Start sprint'}
            </Button>
          </div>
        )}
      </div>

      <footer className="practice-feedback" aria-live="polite">
        {practising && feedback && (
          <>
            <div className={feedback.correct ? 'text-positive' : 'text-negative'}>
              <strong>
                {feedback.correct ? <CheckIcon /> : <CloseIcon />}
                {feedback.summary}
              </strong>
              {feedback.detail && <p>{feedback.detail}</p>}
            </div>
            {!timed && (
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
          </>
        )}
      </footer>
    </section>
  );
}
