import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { Stave } from '../notation/Stave';
import { pianoSynth } from '../audio/pianoSynth';
import {
  generateIntervalQuestion,
  intervalsForDifficulty,
  type IntervalQuestion,
} from '../theory/intervals';
import {
  formatPitch,
  midiOf,
  pitchFromStaffStep,
  samePitchSpelling,
  staffStep,
  type Accidental,
  type SpelledPitch,
} from '../theory/pitch';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell, ListenPrompt } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

type IntervalMode = 'name' | 'write' | 'ear';

export function IntervalsDrill(props: CommonDrillProps) {
  const { mode, modalOpen } = props;
  const [taskMode, setTaskMode] = useState<IntervalMode>('name');
  const [harder, setHarder] = useState(() =>
    intervalsForDifficulty(true).some((q) => q.id === props.initialSkillId && q.harderOnly),
  );
  const [question, setQuestion] = useState<IntervalQuestion>(() =>
    generateIntervalQuestion({ harder: false }),
  );
  const [writtenUpper, setWrittenUpper] = useState<SpelledPitch>(() =>
    pitchFromStaffStep(staffStep(question.lower, question.clef) + 2, question.clef, 0),
  );

  const session = useDrillSession(
    props,
    'intervals',
    `${taskMode} · ${harder ? 'Harder' : 'Standard'}`,
    60,
  );
  const { sprint, feedback, reset, answer } = session;

  const playInterval = useCallback((q: IntervalQuestion) => {
    const low = midiOf(q.lower);
    const high = midiOf(q.upper);
    pianoSynth.playSequence([
      { midis: [low], atSec: 0, durationSec: 0.65 },
      { midis: [high], atSec: 0.55, durationSec: 0.7 },
      { midis: [low, high], atSec: 1.35, durationSec: 1.0 },
    ]);
  }, []);

  const loadNext = useCallback(
    async (nextHarder = harder, nextTaskMode = taskMode, excludeId?: string) => {
      pianoSynth.stopAll();
      const isCurrent = reset();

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
        nextQ = generateIntervalQuestion({ spec: forced, harder: nextHarder });
      } else {
        nextQ = generateIntervalQuestion({ harder: nextHarder });
      }
      setQuestion(nextQ);
      setWrittenUpper(pitchFromStaffStep(staffStep(nextQ.lower, nextQ.clef) + 2, nextQ.clef, 0));
      if (nextTaskMode === 'ear') {
        playInterval(nextQ);
      }
    },
    [reset, harder, mode, playInterval, taskMode],
  );

  useEffect(() => {
    if (mode === 'fsrs') void loadNext();
    return () => pianoSynth.stopAll();
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const finishAnswer = useCallback(
    (correct: boolean) => {
      playInterval(question);
      const summary = correct
        ? `Correct — ${question.spec.name}`
        : `Expected ${question.spec.name}`;
      const detail = `${formatPitch(question.lower, true)} → ${formatPitch(question.upper, true)}`;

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
    [answer, harder, loadNext, playInterval, question, taskMode],
  );

  const nudgeWritten = useCallback(
    (delta: number) => {
      setWrittenUpper((prev) => {
        const nextStep = Math.max(
          staffStep(question.lower, question.clef),
          Math.min(12, staffStep(prev, question.clef) + delta),
        );
        return pitchFromStaffStep(nextStep, question.clef, prev.accidental);
      });
    },
    [question],
  );

  const setAcc = useCallback((acc: Accidental) => {
    setWrittenUpper((prev) => ({ ...prev, accidental: acc }));
  }, []);

  useMusicShortcuts(
    (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        playInterval(question);
        return;
      }
      if (feedback) return;
      if (taskMode !== 'write') {
        const index = '1234567890-=[]'.indexOf(e.key);
        const spec = choices[index];
        if (spec) {
          e.preventDefault();
          finishAnswer(matches(spec));
        }
      } else {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          nudgeWritten(1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          nudgeWritten(-1);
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
          finishAnswer(samePitchSpelling(writtenUpper, question.upper));
        }
      }
    },
    { enabled: session.active && !modalOpen },
  );

  const choices = intervalsForDifficulty(harder).filter(
    (spec) => taskMode !== 'ear' || spec.id !== 'int:d5',
  );
  const matches = (spec: typeof question.spec) =>
    taskMode === 'ear' ? spec.semitones === question.spec.semitones : spec.id === question.spec.id;

  return (
    <DrillShell
      title="Intervals"
      subtitle="Identify or write the distance between two notes."
      mode={mode}
      session={session}
      onStart={() => {
        sprint.start();
        void loadNext();
      }}
      controls={
        <>
          <SegmentedPills
            value={taskMode}
            onChange={(v) => {
              setTaskMode(v);
              if (mode === 'fsrs') void loadNext(harder, v);
            }}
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
            onChange={(v) => {
              const isHard = v === 'harder';
              setHarder(isHard);
              if (mode === 'fsrs') void loadNext(isHard, taskMode);
            }}
            label="Difficulty"
            size="sm"
            options={[
              { value: 'standard', label: 'Standard' },
              { value: 'harder', label: 'Include tritone' },
            ]}
          />
        </>
      }
      audioAction={
        <Button variant="secondary" size="sm" onClick={() => playInterval(question)}>
          Play interval
        </Button>
      }
      stage={
        taskMode === 'ear' && !feedback ? (
          <ListenPrompt>Which interval do you hear?</ListenPrompt>
        ) : (
          <div className="flex w-full max-w-md flex-col items-center gap-2">
            {taskMode === 'write' && (
              <div className="font-display text-xl font-medium text-ink">
                Write a <span className="text-accent-ink">{question.spec.name}</span> above{' '}
                {formatPitch(question.lower)}
              </div>
            )}
            <Stave
              clef={question.clef}
              events={
                taskMode === 'write'
                  ? [
                      { pitches: [question.lower], beats: 4 },
                      {
                        pitches: [writtenUpper],
                        beats: 4,
                        forceAccidental: writtenUpper.accidental !== 0,
                        state: feedback ? (feedback.correct ? 'correct' : 'wrong') : 'active',
                      },
                    ]
                  : [
                      { pitches: [question.lower], beats: 4 },
                      {
                        pitches: [question.upper],
                        beats: 4,
                        state: feedback ? (feedback.correct ? 'correct' : 'wrong') : 'default',
                      },
                    ]
              }
              onStepClick={
                taskMode === 'write' && !feedback
                  ? (step) => {
                      const clamped = Math.max(staffStep(question.lower, question.clef), step);
                      setWrittenUpper((prev) =>
                        pitchFromStaffStep(clamped, question.clef, prev.accidental),
                      );
                    }
                  : undefined
              }
              ariaLabel="Interval stave"
            />
          </div>
        )
      }
      answerArea={
        taskMode === 'write' ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={Boolean(feedback)}
              aria-label="Lower pitch"
              onClick={() => nudgeWritten(-1)}
            >
              Down
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={Boolean(feedback)}
              aria-label="Raise pitch"
              onClick={() => nudgeWritten(1)}
            >
              Up
            </Button>
            <Button
              variant={writtenUpper.accidental === -1 ? 'primary' : 'secondary'}
              size="sm"
              disabled={Boolean(feedback)}
              aria-label="Flat"
              onClick={() => setAcc(-1)}
            >
              ♭
            </Button>
            <Button
              variant={writtenUpper.accidental === 0 ? 'primary' : 'secondary'}
              size="sm"
              disabled={Boolean(feedback)}
              aria-label="Natural"
              onClick={() => setAcc(0)}
            >
              ♮
            </Button>
            <Button
              variant={writtenUpper.accidental === 1 ? 'primary' : 'secondary'}
              size="sm"
              disabled={Boolean(feedback)}
              aria-label="Sharp"
              onClick={() => setAcc(1)}
            >
              ♯
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={Boolean(feedback)}
              onClick={() => finishAnswer(samePitchSpelling(writtenUpper, question.upper))}
            >
              Check
            </Button>
          </div>
        ) : (
          <div className="interval-grid mx-auto grid">
            {choices.map((spec) => (
              <Button
                key={spec.id}
                data-correct={Boolean(feedback) && matches(spec)}
                variant="secondary"
                size="sm"
                disabled={Boolean(feedback)}
                onClick={() => finishAnswer(matches(spec))}
              >
                {taskMode === 'ear' && spec.harderOnly ? 'Tritone' : spec.shortName}
              </Button>
            ))}
          </div>
        )
      }
    />
  );
}
