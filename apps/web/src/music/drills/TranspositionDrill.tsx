import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { Stave } from '../notation/Stave';
import { pianoSynth } from '../audio/pianoSynth';
import {
  TRANSPOSING_INSTRUMENTS,
  checkTranspositionAnswer,
  generateTranspositionQuestion,
  type TranspositionDirection,
  type TranspositionQuestion,
} from '../theory/transposition';
import {
  formatPitch,
  midiOf,
  pitchFromStaffStep,
  staffStep,
  type Accidental,
  type SpelledPitch,
} from '../theory/pitch';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

export function TranspositionDrill(props: CommonDrillProps) {
  const { mode, modalOpen } = props;
  const [directionMode, setDirectionMode] = useState<'both' | TranspositionDirection>('both');
  const [question, setQuestion] = useState<TranspositionQuestion>(() =>
    generateTranspositionQuestion({ directionMode: 'both' }),
  );
  const [answers, setAnswers] = useState<SpelledPitch[]>(() => [...question.sourceNotes]);
  const [cursor, setCursor] = useState(0);
  const [results, setResults] = useState<boolean[] | null>(null);

  const session = useDrillSession(props, 'transposition', directionMode, 90);
  const { sprint, feedback, reset, answer } = session;

  const loadNext = useCallback(
    async (nextDir = directionMode, excludeId?: string) => {
      pianoSynth.stopAll();
      const isCurrent = reset();
      setResults(null);
      setCursor(0);

      let nextQ: TranspositionQuestion;
      if (mode === 'fsrs') {
        const due = await selectNextDueSkill({
          moduleId: 'transposition',
          excludeId,
          matches: (id) => nextDir === 'both' || id.endsWith(':' + nextDir),
        });
        if (!isCurrent()) return;
        if (due) {
          const parts = due.skillId.split(':');
          const instrId = `${parts[0]}:${parts[1]}`;
          const dir = (parts[2] as TranspositionDirection) ?? 'concert-to-written';
          const instr = TRANSPOSING_INSTRUMENTS.find((i) => i.id === instrId);
          nextQ = generateTranspositionQuestion({ instrument: instr, directionMode: dir });
        } else {
          nextQ = generateTranspositionQuestion({ directionMode: nextDir });
        }
      } else {
        nextQ = generateTranspositionQuestion({ directionMode: nextDir });
      }
      setQuestion(nextQ);
      setAnswers([...nextQ.sourceNotes]);
    },
    [reset, directionMode, mode],
  );

  useEffect(() => {
    if (mode === 'fsrs') void loadNext();
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const skillId = `${question.instrument.id}:${question.direction}`;

  const nudge = useCallback(
    (delta: number) => {
      setAnswers((prev) =>
        prev.map((p, i) => {
          if (i !== cursor) return p;
          const nextStep = Math.max(
            -7,
            Math.min(15, staffStep(p, question.instrument.clef) + delta),
          );
          return pitchFromStaffStep(nextStep, question.instrument.clef, p.accidental);
        }),
      );
    },
    [cursor, question.instrument.clef],
  );

  const setAcc = useCallback(
    (acc: Accidental) => {
      setAnswers((prev) => prev.map((p, i) => (i === cursor ? { ...p, accidental: acc } : p)));
    },
    [cursor],
  );

  const handleCheck = useCallback(() => {
    if (feedback) return;
    const perNote = checkTranspositionAnswer(question.targetNotes, answers);
    const correct = perNote.every(Boolean);
    setResults(perNote);

    pianoSynth.playSequence(
      question.targetNotes.map((p, i) => ({
        midis: [midiOf(p)],
        atSec: i * 0.35,
        durationSec: 0.32,
      })),
    );

    const expectedStr = question.targetNotes.map((p) => formatPitch(p, true)).join('  ');
    const summary = correct ? 'Exact transposition' : `Expected: ${expectedStr}`;

    answer(
      skillId,
      {
        correct,
        summary,
        detail: `${question.instrument.name} — ${question.instrument.pitchLabel}`,
      },
      () => void loadNext(directionMode, skillId),
    );
  }, [answer, answers, directionMode, feedback, loadNext, question, skillId]);

  useMusicShortcuts(
    (e) => {
      if (!feedback) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setCursor((c) => Math.max(0, c - 1));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setCursor((c) => Math.min(answers.length - 1, c + 1));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          nudge(1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          nudge(-1);
        } else if (e.key === '#') {
          e.preventDefault();
          setAcc(1);
        } else if (e.key.toLowerCase() === 'b') {
          e.preventDefault();
          setAcc(-1);
        } else if (e.key.toLowerCase() === 'n') {
          e.preventDefault();
          setAcc(0);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          handleCheck();
        }
      }
    },
    { enabled: session.active && !modalOpen },
  );

  const directionHeading =
    question.direction === 'concert-to-written'
      ? `Concert → Written for ${question.instrument.name}`
      : `Written → Concert for ${question.instrument.name}`;

  return (
    <DrillShell
      title="Transposition"
      subtitle="Transpose short melodies accurately between concert and written pitch."
      mode={mode}
      session={session}
      onStart={() => {
        sprint.start();
        void loadNext();
      }}
      controls={
        <SegmentedPills
          value={directionMode}
          onChange={(v) => {
            setDirectionMode(v);
            void loadNext(v);
          }}
          label="Direction"
          size="sm"
          options={[
            { value: 'both', label: 'Both ways' },
            { value: 'concert-to-written', label: 'Concert → written' },
            { value: 'written-to-concert', label: 'Written → concert' },
          ]}
        />
      }
      stage={
        <div className="transpose-stage flex w-full max-w-xl flex-col gap-3">
          <div className="text-center">
            <div className="font-display text-base font-medium text-ink">{directionHeading}</div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="px-2">
              <div className="px-2 text-sm font-medium  text-ink-faint">
                Given ({question.direction === 'concert-to-written' ? 'Concert' : 'Written'})
              </div>
              <Stave
                clef={question.instrument.clef}
                events={question.sourceNotes.map((p) => ({
                  pitches: [p],
                  beats: 1,
                  forceAccidental: p.accidental !== 0,
                }))}
                width={320}
                height={150}
                ariaLabel="Source melody"
              />
            </div>

            <div className="px-2">
              <div className="px-2 text-sm font-medium  text-accent-ink">
                Your answer ({question.direction === 'concert-to-written' ? 'Written' : 'Concert'})
              </div>
              <Stave
                clef={question.instrument.clef}
                selectedIndex={feedback ? undefined : cursor}
                events={answers.map((p, i) => ({
                  pitches: [p],
                  beats: 1,
                  forceAccidental: p.accidental !== 0,
                  state: results
                    ? results[i]
                      ? 'correct'
                      : 'wrong'
                    : i === cursor
                      ? 'active'
                      : 'default',
                }))}
                onEventClick={feedback ? undefined : setCursor}
                onStepClick={
                  feedback
                    ? undefined
                    : (step, index) => {
                        setAnswers((prev) =>
                          prev.map((p, i) =>
                            i === index
                              ? pitchFromStaffStep(step, question.instrument.clef, p.accidental)
                              : p,
                          ),
                        );
                      }
                }
                width={320}
                height={150}
                ariaLabel="Transposed melody editor"
              />
            </div>
          </div>
        </div>
      }
      answerArea={
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={Boolean(feedback)}
            onClick={() => setCursor((c) => Math.max(0, c - 1))}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={Boolean(feedback)}
            onClick={() => setCursor((c) => Math.min(answers.length - 1, c + 1))}
          >
            Next
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={Boolean(feedback)}
            aria-label="Lower pitch"
            onClick={() => nudge(-1)}
          >
            ↓
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={Boolean(feedback)}
            aria-label="Raise pitch"
            onClick={() => nudge(1)}
          >
            ↑
          </Button>
          <Button
            variant={answers[cursor]?.accidental === -1 ? 'primary' : 'secondary'}
            size="sm"
            disabled={Boolean(feedback)}
            aria-label="Flat"
            onClick={() => setAcc(-1)}
          >
            ♭
          </Button>
          <Button
            variant={answers[cursor]?.accidental === 0 ? 'primary' : 'secondary'}
            size="sm"
            disabled={Boolean(feedback)}
            aria-label="Natural"
            onClick={() => setAcc(0)}
          >
            ♮
          </Button>
          <Button
            variant={answers[cursor]?.accidental === 1 ? 'primary' : 'secondary'}
            size="sm"
            disabled={Boolean(feedback)}
            aria-label="Sharp"
            onClick={() => setAcc(1)}
          >
            ♯
          </Button>
          <Button size="sm" disabled={Boolean(feedback)} variant="primary" onClick={handleCheck}>
            Check
          </Button>
        </div>
      }
    />
  );
}
