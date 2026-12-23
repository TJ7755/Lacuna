import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { MusicTool } from './MusicTools';
import { usePracticeFrame } from './practiceFrame';
import type { useDrillSession } from './useDrillSession';
import { points } from './SkillMap';
import { useMusicShortcuts } from './useMusicShortcuts';

export type PracticeMode = 'fsrs' | 'timed';

interface DrillShellProps {
  question: ReactNode;
  /** The question is a sentence or two rather than a few words. */
  long?: boolean;
  mode: PracticeMode;
  session: ReturnType<typeof useDrillSession>;
  /** Draws the first question. */
  onStart: () => void | Promise<void>;
  startDisabled?: boolean;
  controls?: ReactNode;
  /** Changing this draws a new first question. */
  optionsKey?: string;
  stage?: ReactNode;
  /** A stage that sets its own height and has no panel behind it. */
  open?: boolean;
  answerArea: ReactNode;
  history?: ReactNode;
  audioAction?: ReactNode;
}

const lengthOf = (seconds: number) => (seconds === 60 ? '60 seconds' : `${seconds / 60} minutes`);

export function DrillShell({
  question,
  long = false,
  mode,
  controls,
  stage,
  open = false,
  answerArea,
  history,
  audioAction,
  session,
  optionsKey = session.variant,
  onStart,
  startDisabled = false,
}: DrillShellProps) {
  const { sprint, feedback, advance, paused, best, answered } = session;
  const { acts, report, fly } = usePracticeFrame();
  const box = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(false);
  const timed = mode === 'timed';
  const summary = timed && sprint.phase === 'summary';

  const begin = useRef<() => Promise<void>>(async () => {});
  begin.current = async () => {
    if (startDisabled) return;
    session.ready();
    await onStart();
    setDrawn(true);
  };
  useEffect(() => {
    void begin.current();
  }, [mode, startDisabled, optionsKey, session.topic]);

  // Scores arrive after the page opens, and this round's own must not count as the one to beat.
  const [before, setBefore] = useState(best);
  if (sprint.phase === 'ready' && before !== best) setBefore(best);
  const { phase, score, secondsLeft, durationSec } = sprint;
  useEffect(() => {
    report(
      timed
        ? { phase, score, best: before, secondsLeft: phase === 'ready' ? durationSec : secondsLeft }
        : null,
    );
  }, [report, timed, phase, score, before, secondsLeft, durationSec]);
  useEffect(() => () => report(null), [report]);

  const flown = useRef(feedback);
  useLayoutEffect(() => {
    if (flown.current === feedback) return;
    flown.current = feedback;
    if (!feedback?.correct || !answered) return;
    const from =
      box.current?.querySelector(
        '[data-correct="true"], .piano-keys [data-active="true"], .term-actions input',
      ) ?? [...(box.current?.querySelectorAll('.music-answers .button-control') ?? [])].at(-1);
    fly(timed ? { score } : { skill: answered }, from ?? null);
  }, [feedback, answered, timed, score, fly]);

  useMusicShortcuts(
    (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      void begin.current();
    },
    { enabled: summary && !session.modalOpen },
  );

  const review =
    history ??
    (session.mistakes.length > 0 && (
      <details className="music-mistakes">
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

  const beat = score - before;
  return (
    <>
      {acts &&
        !session.mixed &&
        createPortal(
          <>
            {controls && !(timed && phase === 'active') && (
              <MusicTool
                label="Change options"
                open={session.optionsOpen}
                onChange={session.setOptionsOpen}
              >
                <div className="music-options">{controls}</div>
              </MusicTool>
            )}
            <SegmentedPills
              label="How to practise"
              value={mode}
              onChange={session.changeMode}
              options={[
                { value: 'fsrs', label: 'Practise' },
                { value: 'timed', label: lengthOf(durationSec) },
              ]}
            />
          </>,
          acts,
        )}
      {summary ? (
        <>
          <div className="study-words">
            <h2 className="study-line">{points(score)}</h2>
            <p className="music-beat">
              {[
                before === 0
                  ? ''
                  : beat > 0
                    ? `${beat} more than your best of ${before}`
                    : beat === 0
                      ? 'The same as your best'
                      : `Your best is ${before}`,
                sprint.answered
                  ? `${sprint.correctCount} of ${sprint.answered} right first time`
                  : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {review}
          </div>
          <div className="music-again">
            <Button variant="primary" size="lg" onClick={() => void begin.current()}>
              Play again
            </Button>
            <Button variant="ghost" size="lg" onClick={() => session.changeMode('fsrs')}>
              Practise
            </Button>
          </div>
        </>
      ) : (
        <div
          ref={box}
          className="music-question"
          style={drawn || startDisabled ? undefined : { visibility: 'hidden' }}
        >
          <h2 className="study-line" data-length={long ? 'medium' : undefined}>
            {question}
          </h2>
          {stage && (
            <div className="score" data-open={open || undefined}>
              {stage}
            </div>
          )}
          <div className="because">
            <p role="status">
              {feedback && (
                <>
                  <b>{feedback.summary}</b> {feedback.detail}
                </>
              )}
            </p>
            {audioAction}
            {!timed && session.locked && (!feedback?.correct || paused) && (
              <Button variant="secondary" onClick={() => void advance()}>
                Next
              </Button>
            )}
          </div>
          <div className="music-answers">{answerArea}</div>
          {!timed && review}
        </div>
      )}
    </>
  );
}
