import { useId, useMemo, useState, type CSSProperties } from 'react';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';
import { Burst, CountUp } from '../ui/Celebration';
import { AnimatedDisclosure } from '../ui/AnimatedDisclosure';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { STUDY_COLUMN } from './studyHeaderLayout';
import type { SessionSummary } from './types';
import './SessionReport.css';

const GRADE_LABELS: Record<number, string> = { 1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy' };

export function SessionReport({
  summary,
  onReturn,
  onContinue,
  onUndo,
  returnLabel = 'Done',
  actionsDisabled = false,
}: {
  summary: SessionSummary;
  onReturn: () => void;
  /** Repeats Simple Learn or continues a session when the caller allows it. */
  onContinue?: () => void;
  onUndo?: () => void;
  returnLabel?: string;
  actionsDisabled?: boolean;
}) {
  const [motionSpeed] = useMotionSpeed();
  const m = speedMultiplier(motionSpeed);
  const detailsId = useId();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { events } = summary;

  // Retries are further answers to the same card, not more cards: count each card once,
  // so the figure matches the number of cards the session started with.
  const total = events.length;
  const cardCount = new Set(events.map((e, index) => e.cardId ?? `answer-${index}`)).size;
  const correct = events.filter((e) => e.correct).length;
  const accuracy = total ? Math.round((correct / total) * 100) : 0;
  const distractions = events.filter((e) => e.distracted).length;

  const meanResponse = useMemo(() => {
    if (events.length === 0) return null;
    return events.reduce((s, e) => s + e.responseTimeSec, 0) / events.length;
  }, [events]);

  const gradeData = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const e of events) counts[e.grade]++;
    return [1, 2, 3, 4].map((g) => ({
      grade: GRADE_LABELS[g],
      count: counts[g],
      g,
    }));
  }, [events]);

  const { masteryBefore, masteryAfter } = summary;
  const delta =
    masteryBefore === null || masteryAfter === null
      ? null
      : Math.round((masteryAfter - masteryBefore) * 100);

  return (
    <main
      className={`session-report ${STUDY_COLUMN}`}
      style={{ '--session-motion': m } as CSSProperties}
      aria-label="Session report"
    >
      <div className="session-report-heading">
        <h1 className="relative">
          {total > 0 && (summary.reachedGoal || accuracy >= 80) && (
            <Burst trigger="session" multiplier={m} count={26} spread={150} />
          )}
          {summary.reachedGoal
            ? 'Goal reached.'
            : summary.timeLimitReached
              ? 'Time’s up'
              : summary.limitReached
                ? 'You’ve hit your daily limit'
                : 'Nice work'}
        </h1>
        {summary.reachedGoal && (
          <svg aria-hidden="true" viewBox="0 0 140 104" className="session-report-cards">
            <g stroke="hsl(var(--paper))" strokeWidth="3">
              <rect
                x="12"
                y="21"
                width="74"
                height="60"
                rx="10"
                transform="rotate(-19 49 51)"
                fill="hsl(var(--ink-soft))"
              />
              <rect
                x="32"
                y="14"
                width="74"
                height="64"
                rx="10"
                transform="rotate(-4 69 46)"
                fill="hsl(var(--positive))"
              />
              <g transform="rotate(13 88 56)">
                <rect x="50" y="23" width="78" height="66" rx="10" fill="hsl(var(--accent))" />
                <path
                  d="m74 56 10 10 20-22"
                  fill="none"
                  stroke="hsl(var(--accent-fg))"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            </g>
          </svg>
        )}
      </div>
      {summary.limitReached && (
        <p className="session-report-notice">You can continue studying or come back tomorrow.</p>
      )}
      {summary.timeLimitReached && (
        <p className="session-report-notice">You can continue studying or take a break.</p>
      )}

      {total === 0 && masteryBefore === null && masteryAfter === null && (
        <p className="session-report-notice">{summary.objectiveLabel}</p>
      )}

      <dl className="session-report-facts">
        <div>
          <dt>{cardCount === 1 ? 'Card reviewed' : 'Cards reviewed'}</dt>
          <dd>
            <CountUp value={cardCount} multiplier={m} />
          </dd>
        </div>
        <div>
          <dt>Accuracy</dt>
          <dd>
            <CountUp value={accuracy} multiplier={m} suffix="%" />
          </dd>
        </div>
        {(masteryBefore !== null || masteryAfter !== null) && (
          <div className="session-report-progress">
            <dt>{summary.objectiveLabel}</dt>
            <dd>
              {masteryBefore === null ? '—' : `${Math.round(masteryBefore * 100)}%`} →{' '}
              <strong>
                {masteryAfter === null ? (
                  '—'
                ) : (
                  <CountUp
                    value={Math.round(masteryAfter * 100)}
                    from={Math.round((masteryBefore ?? masteryAfter) * 100)}
                    multiplier={m}
                    duration={1.4}
                    suffix="%"
                  />
                )}
              </strong>
            </dd>
          </div>
        )}
      </dl>
      {masteryAfter !== null && (
        <ProgressBar
          value={masteryAfter}
          height={6}
          label={summary.objectiveLabel}
          variant={summary.reachedGoal ? 'positive' : 'accent'}
        />
      )}

      <div className="session-report-details">
        <button
          type="button"
          className="session-report-details-trigger"
          aria-expanded={detailsOpen}
          aria-controls={detailsId}
          onClick={() => setDetailsOpen((value) => !value)}
        >
          Session details{' '}
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path
              d="m4 7 5 5 5-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <AnimatedDisclosure open={detailsOpen} retainContent id={detailsId}>
          <div className="session-report-detail-content">
            <dl>
              <div>
                <dt>Mean time</dt>
                <dd>{meanResponse === null ? '—' : `${meanResponse.toFixed(1)}s`}</dd>
              </div>
              <div>
                <dt>Focus</dt>
                <dd>{Math.round(summary.focusFraction * 100)}%</dd>
              </div>
              {delta !== null && (
                <div>
                  <dt>Progress this session</dt>
                  <dd>
                    {delta >= 0 ? '+' : ''}
                    {delta} percentage points
                  </dd>
                </div>
              )}
            </dl>
            {!summary.simpleMode && total > 0 && (
              <section className="session-report-ratings">
                <h2>How you rated</h2>
                <dl>
                  {gradeData.map(({ grade, count, g }) => (
                    <div key={g}>
                      <dt>{grade}</dt>
                      <dd>
                        <span aria-hidden="true" style={{ width: `${(count / total) * 100}%` }} />
                        {count}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {distractions > 0 && (
              <p className="session-report-distractions">
                You left the page during {distractions} of {total}{' '}
                {total === 1 ? 'answer' : 'answers'}. Your grades were unaffected. The timing may be
                less representative.
              </p>
            )}
          </div>
        </AnimatedDisclosure>
      </div>

      <div className="session-report-actions">
        <Button
          variant="primary"
          size="lg"
          hoverScale={false}
          onClick={onReturn}
          disabled={actionsDisabled}
          className="session-report-done"
        >
          {returnLabel}
          <svg
            className="session-report-arrow"
            width="22"
            height="16"
            viewBox="0 0 22 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M1 8h19M14 2l6 6-6 6"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Button>
        {onContinue && (
          <Button
            variant="ghost"
            size="lg"
            hoverScale={false}
            onClick={onContinue}
            disabled={actionsDisabled}
          >
            {summary.limitReached || summary.timeLimitReached ? 'Continue anyway' : 'Keep studying'}
          </Button>
        )}
        {onUndo && (
          <Button
            variant="ghost"
            size="lg"
            hoverScale={false}
            onClick={onUndo}
            disabled={actionsDisabled}
          >
            Undo last answer
          </Button>
        )}
      </div>
    </main>
  );
}
