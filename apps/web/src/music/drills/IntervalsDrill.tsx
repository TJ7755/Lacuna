import { useCallback, useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { Stave } from '../notation/Stave';
import { pianoSynth } from '../audio/pianoSynth';
import {
  INTERVAL_NUM_LABELS,
  INTERVAL_QUALITIES,
  earIntervalsForDifficulty,
  generateIntervalQuestion,
  intervalNumbersForDifficulty,
  intervalsForDifficulty,
  invalidQualityHint,
  isValidIntervalQuality,
  parseAsciiPitchClass,
  type EarIntervalSpec,
  type IntervalNumber,
  type IntervalQuality,
  type IntervalQuestion,
} from '../theory/intervals';
import { LETTERS, formatPitch, midiOf, type Letter } from '../theory/pitch';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell, ListenPrompt } from '../ui/DrillShell';
import { SplitPianoKeys, stepSplitPianoCursor } from '../ui/Piano';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

type IntervalMode = 'name' | 'write' | 'ear';

const EAR_COLS = 4;

export function IntervalsDrill(props: CommonDrillProps) {
  const { mode } = props;
  const [taskMode, setTaskMode] = useState<IntervalMode>('name');
  const [harder, setHarder] = useState(() =>
    intervalsForDifficulty(true).some((q) => q.id === props.initialSkillId && q.harderOnly),
  );
  const [question, setQuestion] = useState<IntervalQuestion>(() =>
    generateIntervalQuestion({ harder: false }),
  );

  // Name mode state
  const [selNum, setSelNum] = useState<IntervalNumber | undefined>(undefined);
  const [selQual, setSelQual] = useState<IntervalQuality | undefined>(undefined);
  const [activeRow, setActiveRow] = useState<0 | 1>(0);
  const [wrongNums, setWrongNums] = useState<ReadonlySet<IntervalNumber>>(() => new Set());
  const [wrongQuals, setWrongQuals] = useState<ReadonlySet<IntervalQuality>>(() => new Set());

  // Write mode state
  const [pianoCursor, setPianoCursor] = useState('F');
  const [wrongKeys, setWrongKeys] = useState<ReadonlySet<string>>(() => new Set());

  // By ear mode state
  const earChoices = useMemo(() => earIntervalsForDifficulty(harder), [harder]);
  const [earCursor, setEarCursor] = useState(() => Math.floor(earChoices.length / 2));
  const [wrongEars, setWrongEars] = useState<ReadonlySet<string>>(() => new Set());

  const numbers = useMemo(() => intervalNumbersForDifficulty(harder), [harder]);

  const session = useDrillSession(
    props,
    'intervals',
    `${taskMode} · ${harder ? 'Harder' : 'Standard'}`,
    120,
    { retryOnWrong: true },
  );
  const { feedback, locked, reset, answer } = session;

  const playInterval = useCallback((q: IntervalQuestion) => {
    const low = midiOf(q.lower);
    const high = midiOf(q.upper);
    pianoSynth.playSequence([
      { midis: [low], atSec: 0, durationSec: 0.72 },
      { midis: [high], atSec: 0.8, durationSec: 0.72 },
      { midis: [low, high], atSec: 1.7, durationSec: 1.35 },
    ]);
  }, []);

  const loadNext = useCallback(
    async (nextHarder = harder, nextTaskMode = taskMode, excludeId?: string) => {
      pianoSynth.stopAll();
      const isCurrent = reset();
      setSelNum(undefined);
      setSelQual(undefined);
      setActiveRow(0);
      setWrongNums(new Set());
      setWrongQuals(new Set());
      setPianoCursor('F');
      setWrongKeys(new Set());
      setWrongEars(new Set());
      setEarCursor(Math.floor(earIntervalsForDifficulty(nextHarder).length / 2));

      let nextQ: IntervalQuestion;
      if (mode === 'fsrs') {
        const pool = intervalsForDifficulty(nextHarder);
        const due = await selectNextDueSkill({
          moduleId: 'intervals',
          excludeId,
          matches: (id) => pool.some((spec) => spec.id === id),
        });
        if (!isCurrent()) return;
        const forced = due ? pool.find((s) => s.id === due.skillId) : undefined;
        nextQ = generateIntervalQuestion({
          spec: forced,
          harder: nextHarder,
          byEar: nextTaskMode === 'ear',
          requireKeyboardUpper: nextTaskMode === 'write',
        });
      } else {
        nextQ = generateIntervalQuestion({
          harder: nextHarder,
          byEar: nextTaskMode === 'ear',
          requireKeyboardUpper: nextTaskMode === 'write',
        });
      }
      setQuestion(nextQ);
      if (nextTaskMode === 'ear') {
        playInterval(nextQ);
      }
    },
    [reset, harder, mode, playInterval, taskMode],
  );

  const recordOutcome = useCallback(
    (correct: boolean, wrongSummary?: string, wrongDetail?: string, guess?: string) => {
      if (correct || mode === 'fsrs') {
        playInterval(question);
      }

      if (!correct && mode === 'timed') {
        answer(
          question.spec.id,
          {
            correct: false,
            review: {
              title: taskMode === 'ear' ? question.earSpec.name : question.spec.name,
              guess,
              example: (
                <>
                  <Stave
                    clef={question.clef}
                    events={
                      question.melodic
                        ? [
                            { pitches: [question.lower], beats: 4 },
                            { pitches: [question.upper], beats: 4 },
                          ]
                        : [{ pitches: [question.lower, question.upper], beats: 4 }]
                    }
                    ariaLabel="Correct interval"
                  />
                  <p>
                    {formatPitch(question.lower, true)} → {formatPitch(question.upper, true)}
                  </p>
                  <Button variant="secondary" size="sm" onClick={() => playInterval(question)}>
                    Replay interval
                  </Button>
                </>
              ),
            },
            summary: wrongSummary ?? 'Incorrect (−5) — try again',
            detail: wrongDetail,
          },
          () => void loadNext(harder, taskMode, question.spec.id),
        );
        return;
      }

      const label = taskMode === 'ear' ? question.earSpec.name : question.spec.name;
      const summary = correct ? `Correct — ${label}` : `Expected ${label}`;
      const detail =
        wrongDetail ??
        `${formatPitch(question.lower, true)} → ${formatPitch(question.upper, true)}`;

      answer(
        question.spec.id,
        {
          correct,
          summary,
          detail,
        },
        () => void loadNext(harder, taskMode, question.spec.id),
      );
    },
    [answer, harder, loadNext, mode, playInterval, question, taskMode],
  );

  const handleCheckName = useCallback(() => {
    if (locked || selNum === undefined || selQual === undefined) return;
    if (selNum === question.spec.number && selQual === question.spec.quality) {
      recordOutcome(true);
      return;
    }

    const numWrong = selNum !== question.spec.number;
    const qualWrong = selQual !== question.spec.quality;
    if (mode === 'timed') {
      if (numWrong) setWrongNums((prev) => new Set(prev).add(selNum));
      if (qualWrong) setWrongQuals((prev) => new Set(prev).add(selQual));
    }

    let detail: string;
    if (!isValidIntervalQuality(selNum, selQual)) {
      detail = invalidQualityHint(selNum);
    } else if (numWrong && qualWrong) {
      detail = 'Both the number and quality are wrong';
    } else if (numWrong) {
      detail = 'The number is wrong';
    } else {
      detail = 'The quality is wrong';
    }

    recordOutcome(
      false,
      'Incorrect (−5) — try again',
      detail,
      INTERVAL_QUALITIES.find((q) => q.id === selQual)?.label + ' ' + INTERVAL_NUM_LABELS[selNum],
    );
  }, [locked, mode, question.spec.number, question.spec.quality, recordOutcome, selNum, selQual]);

  const handleWriteSelect = useCallback(
    (chosen: string) => {
      if (locked) return;
      setPianoCursor(chosen);
      if (chosen === question.upperAscii) {
        recordOutcome(true);
        return;
      }

      if (mode === 'timed') {
        setWrongKeys((prev) => new Set(prev).add(chosen));
      }

      const chosenInfo = parseAsciiPitchClass(chosen);
      const expectedInfo = parseAsciiPitchClass(question.upperAscii);
      let hint: string | undefined;
      if (chosenInfo.letter === expectedInfo.letter) {
        hint = 'Right letter, wrong sharp or flat';
      } else if (chosenInfo.pitchClass === expectedInfo.pitchClass) {
        hint = 'Right sound, wrong letter name — count the letters';
      }

      recordOutcome(false, 'Incorrect (−5) — try again', hint, chosen);
    },
    [locked, mode, question.upperAscii, recordOutcome],
  );

  const handleEarSelect = useCallback(
    (spec: EarIntervalSpec, index: number) => {
      if (locked) return;
      setEarCursor(index);
      if (spec.semitones === question.earSpec.semitones) {
        recordOutcome(true);
        return;
      }
      if (mode === 'timed') {
        setWrongEars((prev) => new Set(prev).add(spec.id));
      }
      recordOutcome(false, 'Incorrect (−5) — try again', undefined, spec.name);
    },
    [locked, mode, question.earSpec.semitones, recordOutcome],
  );

  useMusicShortcuts(
    (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        if (taskMode === 'write' && !locked) {
          pianoSynth.playNote(midiOf(question.lower), 0.7);
        } else {
          playInterval(question);
        }
        return;
      }
      if (locked) return;

      if (taskMode === 'name') {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setActiveRow(0);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setActiveRow(1);
        } else if (e.key >= '1' && e.key <= '9') {
          const idx = Number(e.key) - 1;
          if (activeRow === 0 && idx < numbers.length) {
            e.preventDefault();
            setSelNum(numbers[idx]!);
            if (selQual === undefined) setActiveRow(1);
          } else if (activeRow === 1 && idx < INTERVAL_QUALITIES.length) {
            e.preventDefault();
            setSelQual(INTERVAL_QUALITIES[idx]!.id);
          }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          handleCheckName();
        }
      } else if (taskMode === 'write') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setPianoCursor((c) => stepSplitPianoCursor(c, 'left'));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setPianoCursor((c) => stepSplitPianoCursor(c, 'right'));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setPianoCursor((c) => stepSplitPianoCursor(c, 'up'));
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setPianoCursor((c) => stepSplitPianoCursor(c, 'down'));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          handleWriteSelect(pianoCursor);
        } else {
          const upper = e.key.toUpperCase() as Letter;
          if (LETTERS.includes(upper)) {
            e.preventDefault();
            handleWriteSelect(upper);
          }
        }
      } else {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setEarCursor((c) => Math.max(0, c - 1));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setEarCursor((c) => Math.min(earChoices.length - 1, c + 1));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setEarCursor((c) => (c >= EAR_COLS ? c - EAR_COLS : c));
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setEarCursor((c) => (c + EAR_COLS < earChoices.length ? c + EAR_COLS : c));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const chosen = earChoices[earCursor];
          if (chosen) handleEarSelect(chosen, earCursor);
        }
      }
    },
    { enabled: session.active && !session.modalOpen && !locked },
  );

  const staveEvents = useMemo(() => {
    const state: 'correct' | 'wrong' | 'default' = locked
      ? feedback?.correct
        ? 'correct'
        : 'wrong'
      : 'default';
    if (taskMode === 'write' && !locked) {
      return [{ pitches: [question.lower], beats: 4 as const }];
    }
    if (question.melodic) {
      return [
        { pitches: [question.lower], beats: 4 as const },
        { pitches: [question.upper], beats: 4 as const, state },
      ];
    }
    return [{ pitches: [question.lower, question.upper], beats: 4 as const, state }];
  }, [feedback?.correct, locked, question.lower, question.melodic, question.upper, taskMode]);

  return (
    <DrillShell
      title="Intervals"
      subtitle={
        taskMode === 'name'
          ? 'Name the number and quality of this interval.'
          : taskMode === 'write'
            ? 'Choose the upper note that makes this interval.'
            : 'Listen to the interval and name it.'
      }
      mode={mode}
      session={session}
      onStart={() => void loadNext()}
      controls={
        <>
          <SegmentedPills
            value={taskMode}
            onChange={setTaskMode}
            label="Task"
            size="sm"
            options={[
              { value: 'name', label: 'Name' },
              { value: 'write', label: 'Write' },
              { value: 'ear', label: 'By ear' },
            ]}
          />
          <SegmentedPills
            value={harder ? 'harder' : 'standard'}
            onChange={(v) => setHarder(v === 'harder')}
            label="Difficulty"
            size="sm"
            options={[
              { value: 'standard', label: 'Standard' },
              { value: 'harder', label: 'Harder' },
            ]}
          />
        </>
      }
      audioAction={
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            taskMode === 'write' && !locked
              ? pianoSynth.playNote(midiOf(question.lower), 0.7)
              : playInterval(question)
          }
        >
          {taskMode === 'write' && !locked ? 'Play lower note' : 'Play interval'}
        </Button>
      }
      stage={
        taskMode === 'ear' && !locked ? (
          <ListenPrompt>Which interval do you hear?</ListenPrompt>
        ) : (
          <div className="flex w-full max-w-md flex-col items-center gap-2">
            {taskMode === 'write' && (
              <div className="font-display text-2xl font-medium text-ink">
                <span className="text-accent-ink">{question.spec.name}</span> above
              </div>
            )}
            <Stave
              clef={question.clef}
              height={harder ? 168 : 148}
              events={staveEvents}
              ariaLabel="Interval stave"
            />
          </div>
        )
      }
      answerArea={
        taskMode === 'name' ? (
          <div className="ks-board">
            <div className="ks-row-wrap" data-active={activeRow === 0}>
              <div className="ks-row-label">Number</div>
              <div
                className="ks-row"
                data-cols={numbers.length}
                role="group"
                aria-label="Interval number"
              >
                {numbers.map((num) => (
                  <button
                    key={num}
                    type="button"
                    className="ks-acc"
                    aria-pressed={selNum === num}
                    data-wrong={wrongNums.has(num)}
                    disabled={locked}
                    onClick={() => {
                      setActiveRow(0);
                      setSelNum(num);
                    }}
                  >
                    {INTERVAL_NUM_LABELS[num]}
                  </button>
                ))}
              </div>
            </div>
            <div className="ks-row-wrap" data-active={activeRow === 1}>
              <div className="ks-row-label">Quality</div>
              <div className="ks-row" data-cols={5} role="group" aria-label="Interval quality">
                {INTERVAL_QUALITIES.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    className="ks-acc"
                    aria-pressed={selQual === q.id}
                    data-wrong={wrongQuals.has(q.id)}
                    disabled={locked}
                    onClick={() => {
                      setActiveRow(1);
                      setSelQual(q.id);
                    }}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="ks-actions">
              <Button
                variant="primary"
                disabled={locked || selNum === undefined || selQual === undefined}
                onClick={handleCheckName}
              >
                Check
              </Button>
            </div>
          </div>
        ) : taskMode === 'write' ? (
          <SplitPianoKeys
            active={locked ? question.upperAscii : undefined}
            cursor={locked ? undefined : pianoCursor}
            wrong={wrongKeys}
            disabled={locked}
            onSelect={handleWriteSelect}
          />
        ) : (
          <div className="iv-ear-grid mx-auto grid">
            {earChoices.map((spec, idx) => (
              <Button
                key={spec.id}
                data-correct={locked && spec.semitones === question.earSpec.semitones}
                data-cursor={!locked && earCursor === idx}
                data-wrong={wrongEars.has(spec.id)}
                variant="secondary"
                size="sm"
                disabled={locked}
                onClick={() => handleEarSelect(spec, idx)}
              >
                {spec.name}
              </Button>
            ))}
          </div>
        )
      }
    />
  );
}
