import { useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownView } from '../../../components/markdown/MarkdownView';
import { Button } from '../../../components/ui/Button';
import { presetForSequence } from '../../../db/sequencePresets';
import type { Sequence } from '@lacuna/core/db/types';
import { cn } from '../../../components/ui/cn';
import { SECTION_CARD_SURFACE_CLASS } from '../../../components/ui/SectionCard';
import { useStudyFrame } from '../../../components/learn/studyFrameContext';
import { useRecitationInput } from '../../../state/recitationInput';
import { countOf } from '../../../utils/plural';
import {
  advanceRecitation,
  initialRecitationState,
  isRecitationStateFor,
  presentedLines,
  recitationPlan,
  reviewLines,
  targetLines,
  type RecitationLine,
  type RecitationState,
} from './recitationFlow';
import './SequenceRecitation.css';

interface RecitationCheck {
  results: { itemId: string; correct: boolean }[];
  responseTimeSec: number;
  masteredItemIds: string[];
  /** The whole sequence has been recited: every one of its queued lines is learnt. */
  done: boolean;
}

interface Props {
  sequence: Sequence;
  /** Lines already mastered this session, so a resumed pass skips their chunks. */
  masteredItemIds: ReadonlySet<string>;
  onCheck: (check: RecitationCheck) => Promise<void>;
  /**
   * A scheduled review of one due line: its chunk is recited down to it once, and only
   * that line is graded. Replaces the cumulative flow.
   */
  review?: {
    itemId: string;
    onReveal: (lines: number) => void;
    onGrade: (correct: boolean) => void;
  };
  /** Reports the item ids of the lines in focus (the new line, or those being recited). */
  onFocusLines?: (itemIds: string[]) => void;
  /** A step saved by an earlier visit; ignored unless it still fits the sequence. */
  savedState?: unknown;
  /** Reports each new step so it can be saved, or null once the recitation is done. */
  onStateChange?: (state: RecitationState | null) => void;
}

/** Whether a typed line differs from the answer by more than case, spacing or punctuation. */
function differs(typed: string, answer: string) {
  const plain = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  return plain(typed) !== plain(answer);
}

function CueLine({ line }: { line: RecitationLine }) {
  return (
    <div className="verse-cue">
      {line.speaker && <b>{line.speaker}</b>}
      <MarkdownView source={line.value} />
    </div>
  );
}

/** Cumulative recitation of one lines-mode sequence; see recitationFlow.ts. */
export function SequenceRecitation({
  sequence,
  masteredItemIds,
  onCheck,
  review,
  onFocusLines,
  savedState,
  onStateChange,
}: Props) {
  const plan = useMemo(() => recitationPlan(sequence), [sequence]);
  const [state, setState] = useState<RecitationState>(() =>
    isRecitationStateFor(plan, savedState)
      ? savedState
      : initialRecitationState(plan, masteredItemIds),
  );
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;
  useEffect(() => {
    if (!review) onStateChangeRef.current?.(state.step.kind === 'done' ? null : state);
  }, [state, review]);
  const [input] = useRecitationInput();
  const framed = useStudyFrame() !== null;
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [checking, setChecking] = useState(false);
  const [wrong, setWrong] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const recallStart = useRef(performance.now());
  const rootRef = useRef<HTMLDivElement>(null);

  const { step } = state;
  const phase = review ? 'recall' : state.phase;
  const target = review ? reviewLines(plan, review.itemId) : targetLines(plan, step);
  const mineTarget = target.filter((i) => plan.lines[i].mine);
  const shown = phase === 'present' ? presentedLines(plan, step) : target;
  const terminology = presetForSequence(sequence).terminology;
  const focusKey = shown
    .filter((i) => plan.lines[i].mine)
    .map((i) => plan.lines[i].itemId)
    .join('\n');

  useEffect(() => {
    onFocusLines?.(focusKey ? focusKey.split('\n') : []);
  }, [focusKey, onFocusLines]);

  useEffect(() => {
    if (phase === 'recall' && !checking) recallStart.current = performance.now();
    const focusable = rootRef.current?.querySelector<HTMLElement>('textarea, [data-autofocus]');
    focusable?.focus();
    focusable?.scrollIntoView?.({ block: 'nearest' });
  }, [phase, checking, step]);

  // Lines appear, hide and reflow as steps change; keep the active answer in view through
  // each resize rather than only at the moment it was focused.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const active = document.activeElement;
      if (active instanceof HTMLElement && root.contains(active)) {
        active.scrollIntoView?.({ block: 'nearest' });
      }
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  if (step.kind === 'done' && !review) return null;

  const capitalised = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
  const status = review
    ? `Review from the start of the ${terminology.chunkLabel.toLowerCase()}`
    : step.kind === 'join'
      ? `From the top, ${plan.chunks.length > 1 ? `${terminology.chunkLabel.toLowerCase()}s 1 to ${step.upTo + 1}` : 'every line'}`
      : step.kind === 'done'
        ? ''
        : `${plan.chunks.length > 1 ? `${terminology.chunkLabel} ${step.chunk + 1} of ${plan.chunks.length}, ${terminology.item}` : capitalised(terminology.item)} ${step.unlocked} of ${
            plan.chunks[step.chunk].filter((i) => plan.lines[i].mine).length
          }`;

  async function submit() {
    if (saving) return;
    if (phase === 'present') {
      setState(advanceRecitation(plan, state, new Set()).state);
      return;
    }
    if (!checking) {
      // Revealing an answer never grades it: the learner marks any missed lines.
      setWrong(new Set());
      setChecking(true);
      review?.onReveal(mineTarget.length);
      return;
    }
    if (review) {
      review.onGrade(!wrong.has(review.itemId));
      return;
    }
    await record(wrong);
  }

  async function record(wrong: ReadonlySet<string>) {
    setSaving(true);
    const elapsed = (performance.now() - recallStart.current) / 1000;
    const { state: next, mastered } = advanceRecitation(plan, state, wrong);
    try {
      await onCheck({
        results: mineTarget.map((i) => ({
          itemId: plan.lines[i].itemId,
          correct: !wrong.has(plan.lines[i].itemId),
        })),
        responseTimeSec: elapsed / Math.max(1, mineTarget.length),
        masteredItemIds: mastered,
        done: next.step.kind === 'done',
      });
    } finally {
      setSaving(false);
    }
    setState(next);
    setTyped({});
    setWrong(new Set());
    setChecking(false);
  }

  function toggleWrong(itemId: string) {
    setWrong((previous) => {
      const next = new Set(previous);
      if (!next.delete(itemId)) next.add(itemId);
      return next;
    });
  }

  const nextMine = (index: number) => mineTarget.find((i) => i > index);
  const action =
    phase === 'present'
      ? 'Hide it'
      : !checking
        ? 'Check'
        : review
          ? 'Continue'
          : wrong.size > 0
            ? `Retry ${countOf(wrong.size, `missed ${terminology.item}`)}`
            : 'All correct';
  const verb = input === 'type' ? 'Write' : 'Say';
  const lead =
    phase === 'present'
      ? targetLines(plan, step).filter((i) => plan.lines[i].mine).length > 1
        ? `Read the new ${terminology.item}`
        : 'Read it'
      : checking
        ? `Select missed ${terminology.item}s`
        : !review && step.kind === 'join'
          ? input === 'type'
            ? 'Write from the beginning'
            : 'Say it from the beginning'
          : mineTarget.length > 1
            ? `${verb} all ${countOf(mineTarget.length, terminology.item)}`
            : `${verb} it`;

  return (
    <div
      ref={rootRef}
      className={cn(
        'study-recitation',
        !framed && `${SECTION_CARD_SURFACE_CLASS} mx-auto w-full max-w-2xl px-6 py-8 md:p-10`,
      )}
      onKeyDown={(event) => {
        // While marking, a line's number toggles it, so marking never needs the pointer.
        const digit = /^[1-9]$/.test(event.key) ? mineTarget[Number(event.key) - 1] : undefined;
        if (checking && digit !== undefined && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault();
          toggleWrong(plan.lines[digit].itemId);
          return;
        }
        if (event.key !== 'Enter' || event.shiftKey || event.target instanceof HTMLTextAreaElement)
          return;
        if (event.target instanceof HTMLButtonElement) return;
        event.preventDefault();
        void submit();
      }}
    >
      <h2 className="sr-only">{sequence.name}</h2>
      <p className="sr-only">{status}</p>
      <p className="verse-lead" role="status">
        {lead}
      </p>

      <ol
        className="verses scroll-edge-fade"
        aria-label={phase === 'present' ? 'New line' : 'Recitation'}
      >
        {shown.map((index) => {
          const line = plan.lines[index];
          if (!line.mine) {
            return (
              <li key={line.itemId}>
                <CueLine line={line} />
              </li>
            );
          }
          const position = mineTarget.indexOf(index) + 1;
          const label = `${terminology.item} ${position}`;
          const hidden = phase === 'recall' && !checking;
          if (hidden && input === 'type') {
            return (
              <li key={line.itemId}>
                <textarea
                  aria-label={label}
                  rows={1}
                  value={typed[line.itemId] ?? ''}
                  onChange={(event) => setTyped({ ...typed, [line.itemId]: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing)
                      return;
                    event.preventDefault();
                    const next = nextMine(index);
                    const field =
                      next === undefined
                        ? null
                        : rootRef.current?.querySelector<HTMLElement>(
                            `textarea[data-line="${plan.lines[next].itemId}"]`,
                          );
                    if (field) field.focus();
                    else void submit();
                  }}
                  data-line={line.itemId}
                  className="verse verse-field"
                />
              </li>
            );
          }
          const isWrong = wrong.has(line.itemId);
          const answer = typed[line.itemId];
          const words = (
            <span className="verse-words" aria-hidden={hidden || undefined}>
              <MarkdownView source={line.value} />
            </span>
          );
          // Only its bar changes as a line is hidden and shown again, so it stays one element.
          return (
            <li key={line.itemId}>
              <button
                type="button"
                className="verse"
                data-press="none"
                data-hidden={hidden || undefined}
                data-written={(checking && input === 'type') || undefined}
                data-miss={isWrong || undefined}
                disabled={!checking}
                aria-pressed={checking ? isWrong : undefined}
                aria-keyshortcuts={checking && position <= 9 ? String(position) : undefined}
                aria-label={
                  checking ? `${label}: ${isWrong ? 'marked wrong' : 'correct'}` : undefined
                }
                onClick={() => toggleWrong(line.itemId)}
              >
                {hidden && <span className="sr-only">{capitalised(label)}</span>}
                {words}
                {checking && input === 'type' && answer?.trim() && differs(answer, line.value) && (
                  <span className="verse-wrote">You wrote “{answer.trim()}”</span>
                )}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="verse-action">
        <Button
          variant="primary"
          size="lg"
          className="w-full max-w-md"
          data-autofocus={input === 'aloud' || phase === 'present' || checking ? true : undefined}
          disabled={saving}
          onClick={() => void submit()}
        >
          {action}
        </Button>
      </div>
    </div>
  );
}
