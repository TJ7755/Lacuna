import { useCallback, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { TranspositionStave } from '../notation/TranspositionStave';
import { pianoSynth } from '../audio/pianoSynth';
import {
  TRANSPOSING_INSTRUMENTS,
  evaluateTranspositionAnswer,
  formatFifthsLabel,
  generateTranspositionQuestion,
  nearestStaffStepForLetter,
  printPartNotes,
  transpositionPlaybackEvents,
  type TranspositionAccidental,
  type TranspositionDirection,
  type TranspositionQuestion,
  type TranspositionSlot,
} from '../theory/transposition';
import type { Letter } from '../theory/pitch';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

const ALL_INSTRUMENT_IDS = TRANSPOSING_INSTRUMENTS.map((i) => i.id);

function emptySlotsFor(q: TranspositionQuestion): TranspositionSlot[] {
  return q.rhythm.map(() => ({ step: null, acc: '' }));
}

export function TranspositionDrill(props: CommonDrillProps) {
  const { mode } = props;
  const [directionMode, setDirectionMode] = useState<'both' | TranspositionDirection>('both');
  const [enabledInstruments, setEnabledInstruments] =
    useState<readonly string[]>(ALL_INSTRUMENT_IDS);
  const [question, setQuestion] = useState<TranspositionQuestion>(() =>
    generateTranspositionQuestion({ directionMode: 'both', instrumentIds: ALL_INSTRUMENT_IDS }),
  );
  const [answerFifths, setAnswerFifths] = useState(0);
  const [slots, setSlots] = useState<TranspositionSlot[]>(() => emptySlotsFor(question));
  const [cursor, setCursor] = useState(0);
  const [marks, setMarks] = useState<readonly boolean[] | null>(null);
  const [sigWrong, setSigWrong] = useState(false);
  const [playing, setPlaying] = useState(false);
  const playTimerRef = useRef<number | null>(null);
  const typeAdvanceRef = useRef(false);

  const session = useDrillSession(props, 'transposition', directionMode, 300, {
    retryOnWrong: true,
  });
  const { locked, reset, answer } = session;

  const loadNext = useCallback(
    async (nextDir = directionMode, nextInstruments = enabledInstruments, excludeId?: string) => {
      pianoSynth.stopAll();
      if (playTimerRef.current !== null) {
        window.clearTimeout(playTimerRef.current);
        playTimerRef.current = null;
      }
      setPlaying(false);
      const isCurrent = reset();
      setAnswerFifths(0);
      setCursor(0);
      setMarks(null);
      setSigWrong(false);
      typeAdvanceRef.current = false;

      let nextQ: TranspositionQuestion;
      if (mode === 'fsrs') {
        const due = await selectNextDueSkill({
          moduleId: 'transposition',
          excludeId,
          matches: (id) => {
            const parts = id.split(':');
            const instrId = `${parts[0]}:${parts[1]}`;
            const dirOk = nextDir === 'both' || id.endsWith(':' + nextDir);
            return dirOk && nextInstruments.includes(instrId);
          },
        });
        if (!isCurrent()) return;
        if (due) {
          const parts = due.skillId.split(':');
          const instrId = `${parts[0]}:${parts[1]}`;
          const dir = (parts[2] as TranspositionDirection) ?? 'concert-to-written';
          const instr = TRANSPOSING_INSTRUMENTS.find((i) => i.id === instrId);
          nextQ = generateTranspositionQuestion({
            instrument: instr,
            instrumentIds: nextInstruments,
            directionMode: dir,
          });
        } else {
          nextQ = generateTranspositionQuestion({
            directionMode: nextDir,
            instrumentIds: nextInstruments,
          });
        }
      } else {
        nextQ = generateTranspositionQuestion({
          directionMode: nextDir,
          instrumentIds: nextInstruments,
        });
      }
      setQuestion(nextQ);
      setSlots(emptySlotsFor(nextQ));
    },
    [reset, directionMode, enabledInstruments, mode],
  );

  const skillId = `${question.instrument.id}:${question.direction}`;

  const clearMarks = useCallback(() => {
    setMarks(null);
    setSigWrong(false);
  }, []);

  const playMelody = useCallback(() => {
    if (playTimerRef.current !== null) {
      window.clearTimeout(playTimerRef.current);
      playTimerRef.current = null;
    }
    const events = transpositionPlaybackEvents(question);
    setPlaying(true);
    pianoSynth.playSequence(events);
    const last = events[events.length - 1];
    const totalMs = last ? Math.ceil((last.atSec + last.durationSec) * 1000) + 80 : 400;
    playTimerRef.current = window.setTimeout(() => {
      playTimerRef.current = null;
      setPlaying(false);
    }, totalMs);
  }, [question]);

  const placeNote = useCallback(
    (slotIndex: number, step: number) => {
      if (locked) return;
      typeAdvanceRef.current = false;
      setCursor(slotIndex);
      setSlots((prev) => prev.map((sl, i) => (i === slotIndex ? { ...sl, step } : sl)));
      clearMarks();
    },
    [locked, clearMarks],
  );

  const nudge = useCallback(
    (delta: number) => {
      if (locked) return;
      setSlots((prev) =>
        prev.map((sl, i) => {
          if (i !== cursor) return sl;
          const base = sl.step === null ? 4 : sl.step;
          return { ...sl, step: Math.max(-6, Math.min(14, base + delta)) };
        }),
      );
      clearMarks();
    },
    [cursor, locked, clearMarks],
  );

  const toggleAcc = useCallback(
    (acc: TranspositionAccidental) => {
      if (locked) return;
      setSlots((prev) =>
        prev.map((sl, i) => {
          if (i !== cursor || sl.step === null) return sl;
          const nextAcc: TranspositionAccidental = acc === '' || sl.acc === acc ? '' : acc;
          return { ...sl, acc: nextAcc };
        }),
      );
      clearMarks();
    },
    [cursor, locked, clearMarks],
  );

  const typeLetter = useCallback(
    (letter: Letter) => {
      if (locked) return;
      const targetIdx = typeAdvanceRef.current && cursor < slots.length - 1 ? cursor + 1 : cursor;
      setCursor(targetIdx);
      setSlots((prev) => {
        const sl = prev[targetIdx];
        let prevPlacedStep: number | null = null;
        for (let i = targetIdx - 1; i >= 0; i--) {
          if (prev[i]!.step !== null) {
            prevPlacedStep = prev[i]!.step;
            break;
          }
        }
        const refStep =
          typeAdvanceRef.current && prevPlacedStep !== null
            ? prevPlacedStep
            : sl && sl.step !== null
              ? sl.step
              : prevPlacedStep !== null
                ? prevPlacedStep
                : 4;
        const nextStep = nearestStaffStepForLetter(letter, question.target.clef, refStep);
        return prev.map((item, i) => (i === targetIdx ? { step: nextStep, acc: '' } : item));
      });
      typeAdvanceRef.current = true;
      clearMarks();
    },
    [cursor, locked, question.target.clef, slots.length, clearMarks],
  );

  const stepFifths = useCallback(
    (delta: number) => {
      if (locked) return;
      setAnswerFifths((prev) => Math.max(-7, Math.min(7, prev + delta)));
      clearMarks();
    },
    [locked, clearMarks],
  );

  const allPlaced = slots.every((s) => s.step !== null);

  const handleCheck = useCallback(() => {
    if (locked || !allPlaced) return;
    const result = evaluateTranspositionAnswer(question, answerFifths, slots);
    setMarks(result.marks);
    setSigWrong(result.sigWrong);

    if (result.ok) {
      playMelody();
    }

    answer(
      skillId,
      {
        correct: result.ok,
        review: result.ok
          ? undefined
          : {
              title:
                question.instrument.name +
                ' · ' +
                question.given.label +
                ' → ' +
                question.target.label,
              example: (
                <>
                  <p>Question · {question.given.label}</p>
                  <TranspositionStave
                    clef={question.given.clef}
                    fifths={question.given.fifths}
                    alignedSigCount={7}
                    timeSig={question.timeSig}
                    rhythm={question.rhythm}
                    notes={printPartNotes(question.given, question.timeSig, question.rhythm)}
                    ariaLabel="Original melody"
                  />
                  <p>Correct answer · {formatFifthsLabel(question.target.fifths)}</p>
                  <TranspositionStave
                    clef={question.target.clef}
                    fifths={question.target.fifths}
                    alignedSigCount={7}
                    timeSig={question.timeSig}
                    rhythm={question.rhythm}
                    notes={printPartNotes(question.target, question.timeSig, question.rhythm)}
                    ariaLabel="Correct transposition"
                  />
                  <p>Your first answer · {formatFifthsLabel(answerFifths)}</p>
                  <TranspositionStave
                    clef={question.target.clef}
                    fifths={answerFifths}
                    alignedSigCount={7}
                    timeSig={question.timeSig}
                    rhythm={question.rhythm}
                    notes={slots.map((slot, i) => ({
                      ...slot,
                      mark: result.marks[i] ? 'good' : 'bad',
                    }))}
                    sigWrong={result.sigWrong}
                    ariaLabel="Your first transposition"
                  />
                  <p>
                    {result.summary}. {result.detail}
                  </p>
                </>
              ),
            },
        summary: result.summary,
        detail: result.detail,
      },
      () => void loadNext(directionMode, enabledInstruments, skillId),
    );
  }, [
    allPlaced,
    answer,
    answerFifths,
    directionMode,
    enabledInstruments,
    loadNext,
    locked,
    playMelody,
    question,
    skillId,
    slots,
  ]);

  const handleDirectionChange = useCallback(
    (next: 'both' | TranspositionDirection) => {
      setDirectionMode(next);
      if (session.active) void loadNext(next, enabledInstruments);
    },
    [enabledInstruments, loadNext, session.active],
  );

  const toggleInstrument = useCallback(
    (id: string) => {
      setEnabledInstruments((prev) => {
        const has = prev.includes(id);
        if (has && prev.length <= 1) return prev;
        const next = has ? prev.filter((x) => x !== id) : [...prev, id];
        if (session.active) void loadNext(directionMode, next);
        return next;
      });
    },
    [directionMode, loadNext, session.active],
  );

  useMusicShortcuts(
    (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        playMelody();
        return;
      }
      if (locked) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        typeAdvanceRef.current = false;
        setCursor((c) => Math.max(0, c - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        typeAdvanceRef.current = false;
        setCursor((c) => Math.min(slots.length - 1, c + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        nudge(1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        nudge(-1);
      } else if (e.key === '#' || e.key === '+') {
        e.preventDefault();
        toggleAcc('#');
      } else if (e.key === '-') {
        e.preventDefault();
        toggleAcc('b');
      } else if (e.key === 'n' || e.key === 'N' || e.key === '=') {
        e.preventDefault();
        toggleAcc('n');
      } else if (e.key === '0') {
        e.preventDefault();
        toggleAcc('');
      } else if (e.key === '[') {
        e.preventDefault();
        stepFifths(-1);
      } else if (e.key === ']') {
        e.preventDefault();
        stepFifths(1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleCheck();
      } else if (/^[a-g]$/i.test(e.key)) {
        e.preventDefault();
        typeLetter(e.key.toUpperCase() as Letter);
      }
    },
    { enabled: session.active && !session.modalOpen },
  );

  const givenNotes = useMemo(
    () =>
      printPartNotes(question.given, question.timeSig, question.rhythm).map((n) => ({
        step: n.step,
        acc: n.acc,
      })),
    [question.given, question.timeSig, question.rhythm],
  );

  const answerNotes = useMemo(
    () =>
      slots.map((sl, i) => ({
        step: sl.step,
        acc: sl.acc,
        mark: marks ? (marks[i] ? ('good' as const) : ('bad' as const)) : null,
      })),
    [slots, marks],
  );

  const alignedSigCount = Math.max(
    Math.abs(question.given.fifths),
    Math.abs(question.target.fifths),
    Math.abs(answerFifths),
  );

  const currentSlot = slots[cursor];
  const canEditAcc = !locked && currentSlot?.step !== null;
  const toWritten = question.direction === 'concert-to-written';
  const taskLine = toWritten
    ? 'Concert (sounding) pitch → Written pitch'
    : `Written pitch → Concert (sounding) pitch${question.target.clef === 'bass' ? ' (bass clef)' : ''}`;

  return (
    <DrillShell
      title="Transposition"
      subtitle="Transpose the two-bar melody with its key signature."
      mode={mode}
      session={session}
      onStart={() => void loadNext()}
      controls={
        <div className="tr-options">
          <SegmentedPills
            value={directionMode}
            onChange={handleDirectionChange}
            label="Direction"
            size="sm"
            options={[
              { value: 'both', label: 'Both ways' },
              { value: 'concert-to-written', label: 'To written' },
              { value: 'written-to-concert', label: 'To concert' },
            ]}
          />
          <div className="tr-inst-group" role="group" aria-label="Instruments">
            {TRANSPOSING_INSTRUMENTS.map((inst) => {
              const active = enabledInstruments.includes(inst.id);
              return (
                <button
                  key={inst.id}
                  type="button"
                  className="tr-inst-chip"
                  aria-pressed={active}
                  onClick={() => toggleInstrument(inst.id)}
                >
                  {inst.shortName}
                </button>
              );
            })}
          </div>
        </div>
      }
      stage={
        <div className="tr-stage">
          <div className="tr-header">
            <div className="tr-heading">
              <span className="tr-inst-name">{question.instrument.name}</span>
              <span className="tr-task-desc">{taskLine}</span>
            </div>
            <div className="audio-controls">
              <Button
                variant="secondary"
                size="sm"
                data-playing={playing ? 'true' : undefined}
                onClick={playMelody}
              >
                {playing ? 'Playing' : 'Play'}
              </Button>
            </div>
          </div>

          <div className="tr-staves">
            <div className="tr-stave-row">
              <div className="tr-stave-label">Given — {question.given.label}</div>
              <TranspositionStave
                clef={question.given.clef}
                fifths={question.given.fifths}
                alignedSigCount={alignedSigCount}
                timeSig={question.timeSig}
                rhythm={question.rhythm}
                notes={givenNotes}
                ariaLabel={`Given melody at ${question.given.label.toLowerCase()}`}
              />
            </div>

            <div className="tr-stave-row">
              <div className="tr-stave-label is-answer">Your answer — {question.target.label}</div>
              <TranspositionStave
                clef={question.target.clef}
                fifths={answerFifths}
                alignedSigCount={alignedSigCount}
                timeSig={question.timeSig}
                rhythm={question.rhythm}
                notes={answerNotes}
                sigWrong={sigWrong}
                selectedIndex={locked ? null : cursor}
                interactive={!locked}
                onPlaceNote={placeNote}
                ariaLabel={`Your answer at ${question.target.label.toLowerCase()}`}
              />
            </div>
          </div>
        </div>
      }
      answerArea={
        <div className="tr-toolbar">
          <div className="tr-tool-group" role="group" aria-label="Key signature">
            <span className="tr-tool-label">Key sig</span>
            <Button
              variant="secondary"
              size="sm"
              disabled={locked || answerFifths <= -7}
              aria-label="Add flat or remove sharp from key signature"
              onClick={() => stepFifths(-1)}
            >
              ♭
            </Button>
            <span className={`tr-sig-val ${sigWrong ? 'is-bad' : ''}`}>
              {formatFifthsLabel(answerFifths)}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={locked || answerFifths >= 7}
              aria-label="Add sharp or remove flat from key signature"
              onClick={() => stepFifths(1)}
            >
              ♯
            </Button>
          </div>

          <div className="tr-tool-group" role="group" aria-label="Note pitch">
            <Button
              variant="secondary"
              size="sm"
              disabled={locked}
              aria-label="Lower note"
              onClick={() => nudge(-1)}
            >
              ↓
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={locked}
              aria-label="Raise note"
              onClick={() => nudge(1)}
            >
              ↑
            </Button>
          </div>

          <div className="tr-tool-group" role="group" aria-label="Accidental">
            <Button
              variant={canEditAcc && currentSlot?.acc === 'b' ? 'primary' : 'secondary'}
              size="sm"
              disabled={!canEditAcc}
              aria-label="Flat"
              onClick={() => toggleAcc('b')}
            >
              ♭
            </Button>
            <Button
              variant={canEditAcc && currentSlot?.acc === 'n' ? 'primary' : 'secondary'}
              size="sm"
              disabled={!canEditAcc}
              aria-label="Natural"
              onClick={() => toggleAcc('n')}
            >
              ♮
            </Button>
            <Button
              variant={canEditAcc && currentSlot?.acc === '#' ? 'primary' : 'secondary'}
              size="sm"
              disabled={!canEditAcc}
              aria-label="Sharp"
              onClick={() => toggleAcc('#')}
            >
              ♯
            </Button>
          </div>

          <Button variant="primary" size="sm" disabled={locked || !allPlaced} onClick={handleCheck}>
            Check
          </Button>
        </div>
      }
    />
  );
}
