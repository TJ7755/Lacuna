import { useRef, useState, type RefObject } from 'react';
import { AnimatePresence, m as motion } from 'motion/react';
import type {
  QuestionSetAttemptAnnotation,
  QuestionSetAttemptRecord,
} from '@lacuna/core/questions/questionSetAttempts';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { sourceAnchorFromSelection } from '../notes/noteAnchors';
import { Button } from '../ui/Button';
import { EditIcon, PlusIcon } from '../ui/icons';
import { collapse } from '../ui/motion';
import { QuestionSetPanel } from './QuestionSetPanel';

const answerText = (attempt: QuestionSetAttemptRecord, nodeId: string) => {
  const response = attempt.responses.find((row) => row.nodeId === nodeId)?.submitted;
  return !response || response.kind === 'multiple-choice' ? '' : response.text;
};

/** Writing a note on, or a correction to, a submitted answer. */
export function QuestionAttemptNoteTools({
  attempt,
  nodeId,
  script,
  busy,
  onAnnotation,
  onCorrection,
  onDraftChange,
}: {
  attempt: QuestionSetAttemptRecord;
  nodeId: string;
  script: RefObject<HTMLDivElement | null>;
  busy: boolean;
  onAnnotation: (annotation: QuestionSetAttemptAnnotation) => void;
  onCorrection: (text: string) => void;
  onDraftChange: (dirty: boolean) => void;
}) {
  const text = answerText(attempt, nodeId);
  const correctionInput = useRef<HTMLTextAreaElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<{ start: number; end: number } | null>(null);
  const savedCorrection = attempt.corrections.find((row) => row.nodeId === nodeId)?.content ?? '';
  const [correction, setCorrection] = useState(savedCorrection);
  /** Text selected in the answer when the note opens becomes the note's highlight. */
  function startNote() {
    const selection = window.getSelection();
    const result =
      text && selection && !selection.isCollapsed && script.current?.contains(selection.anchorNode)
        ? sourceAnchorFromSelection(script.current, text, selection).anchor
        : undefined;
    setAnchor(result ? { start: result.startOffset, end: result.endOffset } : null);
    setNote('');
  }
  function endNote(close: () => void) {
    setNote(null);
    onDraftChange(correction !== savedCorrection);
    close();
  }
  return (
    <>
      <QuestionSetPanel
        title="Add note"
        icon={<PlusIcon width={18} height={18} />}
        panelClassName="qs-practice-panel"
        canClose={!note?.trim()}
        onOpen={startNote}
      >
        {(close) => (
          <>
            {anchor && (
              <blockquote className="qs-note-quote">
                {text.slice(anchor.start, anchor.end)}
              </blockquote>
            )}
            <label className="qs-field">
              <span className="sr-only">Note</span>
              <textarea
                rows={4}
                value={note ?? ''}
                onChange={(event) => {
                  setNote(event.target.value);
                  onDraftChange(
                    Boolean(event.target.value.trim()) || correction !== savedCorrection,
                  );
                }}
              />
            </label>
            <Button
              variant="secondary"
              disabled={!note?.trim() || busy}
              onClick={() => {
                onAnnotation({
                  id: crypto.randomUUID(),
                  nodeId,
                  ...anchor,
                  comment: note!.trim(),
                  createdAt: Date.now(),
                });
                endNote(close);
              }}
            >
              Save note
            </Button>
            <Button variant="ghost" onClick={() => endNote(close)}>
              Cancel
            </Button>
          </>
        )}
      </QuestionSetPanel>
      <QuestionSetPanel
        title="Correction"
        icon={<EditIcon width={18} height={18} />}
        panelClassName="qs-practice-panel"
        canClose={correction === savedCorrection}
      >
        <label className="qs-field">
          <span className="sr-only">Correction</span>
          <textarea
            ref={correctionInput}
            rows={5}
            value={correction}
            onChange={(event) => {
              setCorrection(event.target.value);
              onDraftChange(event.target.value !== savedCorrection || Boolean(note?.trim()));
            }}
          />
        </label>
        <Button
          variant="secondary"
          disabled={busy || correction === savedCorrection}
          onClick={() => {
            onCorrection(correction);
            onDraftChange(Boolean(note?.trim()));
            correctionInput.current?.focus();
          }}
        >
          Save correction
        </Button>
        {correction !== savedCorrection && (
          <Button
            variant="ghost"
            onClick={() => {
              setCorrection(savedCorrection);
              onDraftChange(Boolean(note?.trim()));
              correctionInput.current?.focus();
            }}
          >
            Cancel correction
          </Button>
        )}
      </QuestionSetPanel>
    </>
  );
}

/** The notes already on an answer, each with the words it is about. */
export function QuestionAttemptNotes({
  attempt,
  nodeId,
  busy,
  onRemove,
}: {
  attempt: QuestionSetAttemptRecord;
  nodeId: string;
  busy: boolean;
  onRemove: (id: string) => void;
}) {
  const [speed] = useMotionSpeed();
  const text = answerText(attempt, nodeId);
  return (
    <AnimatePresence initial={false}>
      {attempt.annotations
        .filter((row) => row.nodeId === nodeId)
        .map((row) => (
          <motion.div
            className="attempt-note-row"
            key={row.id}
            {...collapse(speedMultiplier(speed))}
          >
            <div className="attempt-note">
              {row.start !== undefined && <blockquote>{text.slice(row.start, row.end)}</blockquote>}
              <p>{row.comment}</p>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => onRemove(row.id)}
                aria-label={`Remove note: ${row.comment}`}
              >
                Remove
              </Button>
            </div>
          </motion.div>
        ))}
    </AnimatePresence>
  );
}
