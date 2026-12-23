import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import type {
  QuestionSetAttemptRecord,
  QuestionSetResponseValue,
} from '@lacuna/core/questions/questionSetAttempts';
import type { SelfMarkDecision } from '@lacuna/core/questions/questionSets';
import type { flattenQuestionSet } from '../../questions/questionSetAuthoring';
import {
  JEV_JUDGING_MS,
  useJevEvidence,
  useJevPartMarking,
  useJevSettings,
  useJevStatus,
} from '../../jev';
import { usePageShortcuts } from '../../hooks/usePageShortcuts';
import { MarkdownView } from '../markdown/MarkdownView';
import { Button } from '../ui/Button';
import { InfoIcon } from '../ui/icons';
import { ComposerTextarea } from './ComposerTextarea';
import { QuestionSetPanel } from './QuestionSetPanel';
import { bud, fill, fullness, pour } from './markMotion';
import { dimensionNames } from './presentation';

type Part = ReturnType<typeof flattenQuestionSet>[number];
type Fullness = ReturnType<typeof fullness>;

/** Rows with more marks than this show their numbers instead of a dot for each. */
const MAX_BEADS = 6;
/** How long the marks take turns, once the verdicts are in. */
const TURN_MS = 620;

const size = (text: string) =>
  text.length <= 120 ? 'short' : text.length <= 280 ? 'medium' : 'long';

/** One part of an attempt: its question, the answer, and then each mark being found. */
export function QuestionAttemptPart({
  attempt,
  node,
  parents,
  label,
  value,
  marking,
  readOnly,
  m,
  script,
  tools,
  notes,
  onEdit,
  onDecision,
  onSettled,
}: {
  attempt: QuestionSetAttemptRecord;
  node: Part;
  parents: Part[];
  label: string;
  value: QuestionSetResponseValue;
  marking: boolean;
  readOnly: boolean;
  m: number;
  /** The submitted answer, for notes to point into. */
  script: RefObject<HTMLDivElement | null>;
  tools: ReactNode;
  notes: ReactNode;
  onEdit: (value: QuestionSetResponseValue) => void;
  onDecision: (decision: SelfMarkDecision) => void;
  /** False while verdicts are still arriving on screen. */
  onSettled: (settled: boolean) => void;
}) {
  const answer = node.node.answer!;
  const { allocations } = answer;
  const format = answer.response;
  const complete = attempt.status === 'complete';
  const root = useRef<HTMLDivElement>(null);
  const beads = () => [...root.current!.querySelectorAll<HTMLElement>('.mark-bead[data-mark]')];
  const written = value.kind === 'multiple-choice' ? '' : value.text;
  const decided = (id: string) => attempt.decisions.find((row) => row.allocationId === id);

  const jev = useJevPartMarking(
    attempt.id,
    marking && !complete ? node.id : undefined,
    JEV_JUDGING_MS * Math.max(m, 0.3),
  );
  const evidence = useJevEvidence(attempt, node.id);
  const settings = useJevSettings();
  const ready = useJevStatus().state === 'ready';
  // Nothing has been asked for yet in the moment after submitting, so give marking a chance to start.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!marking) return;
    const timer = setTimeout(() => setWaited(true), 1500);
    return () => clearTimeout(timer);
  }, [marking]);
  const reads =
    marking &&
    !complete &&
    format.kind === 'written' &&
    (jev.state === 'marking' || (jev.state === 'idle' && settings.enabled && ready && !waited));

  // Verdicts arrive together and are shown in turn. Anything already decided is simply there.
  const [shown, setShown] = useState<ReadonlySet<string>>(
    () => new Set(attempt.decisions.map((row) => row.allocationId)),
  );
  const full = useRef<Fullness[]>([]);
  const remember = () => {
    full.current = m === 0 ? [] : beads().map(fullness);
  };
  const next = allocations.find(({ id }) => decided(id) && !shown.has(id));
  const taken = useRef(false);
  useEffect(() => {
    if (!next) return;
    const show = () => {
      remember();
      taken.current = true;
      setShown((all) => new Set([...all, next.id]));
    };
    const timer = setTimeout(show, m === 0 ? 0 : taken.current ? TURN_MS * m : 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one turn for each verdict
  }, [next?.id, m]);

  // A choice has nothing to judge, so its marks follow from the answer.
  const picked = value.kind === 'multiple-choice' ? value.selectedOptionIds : [];
  const correct = format.kind === 'multiple-choice' ? format.correctOptionIds : [];
  const certain = correct.length > 0 && allocations.length === 1;
  const matched = correct.length === picked.length && correct.every((id) => picked.includes(id));
  const earned = certain && matched ? allocations[0].maxMarks : 0;
  const given = decided(allocations[0].id);
  const known = marking && !complete && certain && !given;
  // The options already show the result, so the mark needs a row only if the learner changed it.
  const evident = certain && (!given || (given.status === 'awarded' && given.marks === earned));
  useEffect(() => {
    if (!known) return;
    onDecision({ allocationId: allocations[0].id, status: 'awarded', marks: earned });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the answer goes in
  }, [known]);

  const rows = allocations.map((allocation) => {
    const decision = shown.has(allocation.id) ? decided(allocation.id) : undefined;
    const marks = decision?.status === 'awarded' ? decision.marks : undefined;
    const waiting = !decision && (reads || known || Boolean(decided(allocation.id)));
    return { allocation, decision, marks, waiting };
  });
  const reading = rows.findIndex((row) => row.waiting);
  const asking = rows.findIndex((row) => row.marks === undefined && !row.waiting);
  const settled = reading < 0;
  useEffect(() => onSettled(settled), [settled, onSettled]);

  const choose = (id: string, marks: number) => {
    remember();
    setShown((all) => new Set([...all, id]));
    onDecision({ allocationId: id, status: 'awarded', marks });
  };
  const digits = Object.fromEntries(
    asking >= 0 && marking && !complete
      ? Array.from({ length: Math.min(9, rows[asking].allocation.maxMarks) + 1 }, (_, n) => [
          String(n),
          () => choose(rows[asking].allocation.id, n),
        ])
      : [],
  );
  usePageShortcuts(digits);

  // The marks beside the question each drop to the point that can earn them.
  const from = useRef<DOMRect[]>([]);
  const wasMarking = useRef(marking);
  useLayoutEffect(() => {
    if (!marking) {
      from.current = beads().map((bead) => bead.getBoundingClientRect());
      return;
    }
    const start = from.current;
    from.current = [];
    if (wasMarking.current || m === 0) return;
    wasMarking.current = true;
    beads().forEach((bead, i) => {
      const a = start[i];
      const z = bead.getBoundingClientRect();
      if (!a || !bead.animate) return;
      bead.animate(
        [
          { transform: `translate(${a.left - z.left}px, ${a.top - z.top}px)` },
          { transform: 'none' },
        ],
        {
          duration: 440 * m,
          delay: 35 * i * m,
          easing: 'cubic-bezier(.3, 1.2, .4, 1)',
          fill: 'backwards',
        },
      );
    });
  });

  // Whatever earned a mark pours out of the answer into that mark.
  const signature = rows.map((row) => row.marks ?? '').join();
  const before = useRef(rows);
  useLayoutEffect(() => {
    const was = before.current;
    before.current = rows;
    const start = full.current;
    full.current = [];
    if (!start.length || m === 0) return;
    const all = beads();
    let first = 0;
    rows.forEach((row, i) => {
      const count = beadCount(row.allocation.maxMarks);
      const mine = all.slice(first, first + count);
      const old = start.slice(first, first + count);
      first += count;
      if (row.marks === was[i]?.marks) return;
      const at = evidence[row.allocation.id]?.[0]?.start;
      const parent = rows.findIndex(
        (other, j) =>
          j !== i &&
          (was[j]?.marks ?? 0) > 0 &&
          at !== undefined &&
          evidence[other.allocation.id]?.[0]?.start === at,
      );
      const words = script.current?.querySelector(`[data-earned~="${i}"]`);
      mine.forEach((bead, k) => {
        if (!bead.animate || !old[k]) return;
        const won = k < (row.marks ?? 0);
        if (won && k < (was[i]?.marks ?? 0)) return;
        const to = bead.getBoundingClientRect();
        // Words that have already won a mark don't send another: the mark they won divides instead.
        const source =
          parent >= 0
            ? root.current!.querySelector(`[data-row="${parent}"] .mark-bead`)
            : (words ?? undefined);
        const lands = won && Boolean(source);
        if (lands && parent >= 0) bud(source!.getBoundingClientRect(), to, m);
        else if (lands) pour(source!.getClientRects()[0], to, m);
        fill(bead, old[k], won, lands, m);
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a mark on screen changes
  }, [signature]);
  // Keep the point being read in view.
  const spot = reading >= 0 ? reading : asking;
  useEffect(() => {
    if (!marking || spot < 0) return;
    root.current
      ?.querySelector(`[data-row="${spot}"]`)
      ?.scrollIntoView?.({ block: 'nearest', behavior: m === 0 ? 'auto' : 'smooth' });
  }, [marking, spot, m]);
  // Giving a mark takes its buttons away, so the keyboard returns to the question.
  useEffect(() => {
    if (marking && document.activeElement === document.body)
      root.current?.focus({ preventScroll: true });
  }, [marking, signature]);

  const left = rows.filter((row) => row.marks === undefined).length;
  return (
    <div
      ref={root}
      className="attempt-part"
      tabIndex={-1}
      data-attempt-part=""
      role="group"
      aria-labelledby={`qs-question-${node.id}`}
      onKeyDown={(event) => {
        const own = event.target === event.currentTarget;
        const go =
          own &&
          !event.repeat &&
          (event.key === ' ' || event.key === 'Enter') &&
          !event.metaKey &&
          !event.ctrlKey;
        if (!marking || !go) return;
        event.preventDefault();
        event.currentTarget.parentElement
          ?.querySelector<HTMLElement>('[data-attempt-primary], [data-attempt-complete]')
          ?.click();
      }}
    >
      <header className="attempt-part-head">
        <h2 id={`qs-question-${node.id}`}>{label}</h2>
        <div className="attempt-tools">{tools}</div>
      </header>
      {parents.map((parent) =>
        parent.node.prompt.trim() ? (
          <section className="attempt-stem" key={parent.id}>
            <MarkdownView enlargeImages source={parent.node.prompt} />
          </section>
        ) : null,
      )}
      <div className="attempt-prompt" data-length={size(node.node.prompt)}>
        <MarkdownView enlargeImages source={node.node.prompt} />
      </div>
      {!marking && (
        <div
          className="attempt-beads"
          role="img"
          aria-label={`${answer.maxMarks} ${answer.maxMarks === 1 ? 'mark' : 'marks'}`}
          title={`${answer.maxMarks} ${answer.maxMarks === 1 ? 'mark' : 'marks'}`}
        >
          {allocations.some((row) => row.maxMarks > MAX_BEADS) ? (
            <span aria-hidden="true">{answer.maxMarks} marks</span>
          ) : (
            allocations.flatMap((row) =>
              Array.from({ length: row.maxMarks }, (_, i) => (
                <i key={`${row.id}-${i}`} className="mark-bead" data-mark="" />
              )),
            )
          )}
        </div>
      )}
      {format.kind === 'multiple-choice' ? (
        <fieldset className="attempt-picks" aria-labelledby={`qs-question-${node.id}`}>
          <legend className="sr-only">
            {format.selection === 'single' ? 'Choose one answer' : 'Choose all that apply'}
          </legend>
          {format.options.map((option, i) => {
            const on = picked.includes(option.id);
            const right = correct.includes(option.id);
            const letter = String.fromCharCode(65 + i);
            return (
              <div
                key={option.id}
                data-result={
                  marking && correct.length ? (right ? 'won' : on ? 'lost' : undefined) : undefined
                }
              >
                <input
                  type={format.selection === 'single' ? 'radio' : 'checkbox'}
                  name={node.id}
                  aria-labelledby={`${node.id}-${option.id}-content`}
                  disabled={readOnly || marking}
                  checked={on}
                  onChange={() =>
                    onEdit({
                      kind: 'multiple-choice',
                      selectedOptionIds:
                        format.selection === 'single'
                          ? [option.id]
                          : on
                            ? picked.filter((id) => id !== option.id)
                            : [...picked, option.id],
                    })
                  }
                />
                <i
                  className="mark-bead"
                  data-state={marking && right ? 'won' : on ? 'on' : undefined}
                  aria-hidden="true"
                />
                <span id={`${node.id}-${option.id}-content`} className="attempt-pick">
                  <span className="sr-only">{letter}. </span>
                  <MarkdownView enlargeImages source={option.content} />
                </span>
              </div>
            );
          })}
          {marking && picked.length === 0 && <p className="attempt-blank">Unanswered</p>}
        </fieldset>
      ) : marking ? (
        <div
          ref={script}
          className="attempt-script select-text"
          tabIndex={0}
          role="group"
          aria-label="Original answer"
          style={{ ['--lines' as string]: Math.min(3, Math.ceil(written.length / 60) || 1) }}
        >
          {written ? (
            <Script
              text={written}
              attempt={attempt}
              node={node}
              evidence={rows.map((row) => (row.marks ? (evidence[row.allocation.id] ?? []) : []))}
            />
          ) : (
            <span className="attempt-blank">Unanswered</span>
          )}
        </div>
      ) : (
        <ComposerTextarea
          className="attempt-script"
          data-no-typing-feedback=""
          aria-label={format.kind === 'calculation' ? 'Your working and answer' : 'Your answer'}
          aria-describedby={`qs-question-${node.id}`}
          placeholder={format.kind === 'calculation' ? 'Your working and answer' : 'Your answer'}
          readOnly={readOnly}
          value={written}
          onChange={(event) => {
            if (!readOnly) onEdit({ kind: format.kind, text: event.target.value });
          }}
        />
      )}
      {marking && evident && allocations[0].explanation && (
        <div className="attempt-explanation">
          <MarkdownView enlargeImages source={allocations[0].explanation} />
        </div>
      )}
      {marking && !evident && (
        <ul className="attempt-scheme">
          {rows.map(({ allocation, decision, marks, waiting }, i) => {
            const { id, maxMarks } = allocation;
            const count = beadCount(maxMarks);
            const automatic = decision?.markedBy;
            const why = [
              dimensionNames[allocation.dimension],
              automatic && marks !== undefined
                ? `Marked automatically (${Math.round(automatic.confidence * 100)}% sure)`
                : '',
            ]
              .filter(Boolean)
              .join('. ');
            const open = !waiting && !complete && (marks === undefined || count === 0);
            return (
              <li
                key={id}
                data-row={i}
                data-state={
                  waiting ? 'waiting' : marks === undefined ? 'asking' : marks > 0 ? 'won' : 'lost'
                }
                style={{ animationDelay: `${(120 + 35 * i) * m}ms` }}
              >
                {count > 0 && (
                  <span className="attempt-row-beads" title={why}>
                    {Array.from({ length: count }, (_, k) => {
                      const won = k < (marks ?? 0);
                      return (
                        <button
                          key={k}
                          type="button"
                          className="mark-bead"
                          data-mark=""
                          data-press="none"
                          data-state={won ? 'won' : i === reading ? 'reading' : undefined}
                          disabled={marks === undefined || complete || readOnly}
                          aria-pressed={won}
                          aria-label={`Mark ${k + 1} of ${maxMarks}, ${won ? 'awarded' : 'not awarded'}${automatic ? ', marked automatically' : ''}`}
                          onClick={() => choose(id, won && marks === k + 1 ? k : k + 1)}
                        />
                      );
                    })}
                  </span>
                )}
                <div className="attempt-criterion" id={`criterion-${id}`}>
                  <MarkdownView enlargeImages source={allocation.criterion} />
                </div>
                {allocation.explanation && (
                  <QuestionSetPanel
                    title="Explanation"
                    icon={<InfoIcon width={18} height={18} />}
                    panelClassName="qs-practice-panel"
                  >
                    <MarkdownView enlargeImages source={allocation.explanation} />
                  </QuestionSetPanel>
                )}
                {(open || (count === 0 && complete)) && (
                  <span
                    className="attempt-choice"
                    role="group"
                    aria-labelledby={`criterion-${id}`}
                    data-wide={maxMarks > 3 || undefined}
                  >
                    {Array.from({ length: maxMarks + 1 }, (_, n) => (
                      <Button
                        key={n}
                        variant="secondary"
                        size="sm"
                        aria-label={`${n} / ${maxMarks}`}
                        aria-pressed={marks === undefined ? undefined : marks === n}
                        disabled={complete || readOnly}
                        onClick={() => choose(id, n)}
                      >
                        {n}
                      </Button>
                    ))}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {marking && notes}
      {marking && (
        <p className="sr-only" role="status">
          {complete
            ? ''
            : evident && given
              ? earned
                ? 'Correct'
                : 'Not correct'
              : reading >= 0
                ? 'Marking this answer automatically…'
                : jev.state === 'failed'
                  ? 'Automatic marking could not be saved. Choose a mark.'
                  : jev.state === 'unavailable' && left
                    ? 'Automatic marking is paused. Choose a mark.'
                    : ''}
        </p>
      )}
    </div>
  );
}

const beadCount = (marks: number) => (marks <= MAX_BEADS ? marks : 0);

/** The answer as written, with the words that won each mark, and any the learner has noted. */
function Script({
  text,
  attempt,
  node,
  evidence,
}: {
  text: string;
  attempt: QuestionSetAttemptRecord;
  node: Part;
  evidence: { start: number; end: number }[][];
}) {
  const noted = attempt.annotations.filter(
    (row) => row.nodeId === node.id && row.start !== undefined,
  );
  const cuts = [
    ...new Set([
      0,
      text.length,
      ...noted.flatMap((row) => [row.start!, row.end!]),
      ...evidence.flat().flatMap(({ start, end }) => [start, end]),
    ]),
  ].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((start, i) => {
    const end = cuts[i + 1];
    const covers = (range: { start: number; end: number }) =>
      range.start <= start && range.end >= end;
    const earned = evidence.flatMap((ranges, row) => (ranges.some(covers) ? [row] : []));
    const note = noted.some((row) => covers({ start: row.start!, end: row.end! }));
    return earned.length || note ? (
      <mark key={start} data-earned={earned.length ? earned.join(' ') : undefined}>
        {text.slice(start, end)}
      </mark>
    ) : (
      <span key={start}>{text.slice(start, end)}</span>
    );
  });
}
