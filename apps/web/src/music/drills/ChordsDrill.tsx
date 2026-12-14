import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { Stave } from '../notation/Stave';
import { pianoSynth } from '../audio/pianoSynth';
import {
  qualitiesForScope,
  chordSummary,
  generateChordQuestion,
  type ChordQuestion,
  type ChordQuestionKind,
  type ChordScope,
} from '../theory/chords';
import { midiOf } from '../theory/pitch';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell, ListenPrompt } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

export function ChordsDrill(props: CommonDrillProps) {
  const { mode, modalOpen } = props;
  const [kind, setKind] = useState<ChordQuestionKind>('quality');
  const [scope, setScope] = useState<ChordScope>(() =>
    qualitiesForScope('sevenths').some((q) => q.skillId === props.initialSkillId)
      ? 'sevenths'
      : 'triads',
  );
  const [question, setQuestion] = useState<ChordQuestion>(() =>
    generateChordQuestion({ kind: 'quality', scope: 'triads' }),
  );

  const session = useDrillSession(props, 'chords', `${kind} · ${scope}`, 60);
  const { sprint, feedback, reset, answer } = session;

  const playChord = useCallback((q: ChordQuestion) => {
    const midis = q.pitches.map(midiOf);
    pianoSynth.playChord(midis, 1.25, 0.04);
  }, []);

  const loadNext = useCallback(
    async (nextKind = kind, nextScope = scope, excludeId?: string) => {
      pianoSynth.stopAll();
      const isCurrent = reset();
      let nextQ: ChordQuestion;
      if (mode === 'fsrs' && nextKind !== 'roman') {
        const pool = qualitiesForScope(nextScope);
        const due = await selectNextDueSkill({
          moduleId: 'chords',
          excludeId,
          matches: (id) => pool.some((q) => q.skillId === id),
        });
        if (!isCurrent()) return;
        const forced = due ? pool.find((c) => c.skillId === due.skillId) : undefined;
        nextQ = generateChordQuestion({ kind: nextKind, scope: nextScope, quality: forced });
      } else {
        nextQ = generateChordQuestion({ kind: nextKind, scope: nextScope });
      }
      setQuestion(nextQ);
      if (nextKind === 'ear') playChord(nextQ);
    },
    [reset, kind, mode, playChord, scope],
  );

  useEffect(() => {
    if (mode === 'fsrs') void loadNext();
    return () => pianoSynth.stopAll();
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const finishAnswer = useCallback(
    (chosen: string) => {
      if (feedback) return;
      const correct = chosen === question.answerLabel;
      playChord(question);
      const summary = correct
        ? `Correct — ${chordSummary(question)}`
        : `Expected ${chordSummary(question)}`;

      answer(
        question.quality.skillId,
        {
          correct,
          summary,
        },
        () => void loadNext(kind, scope, question.quality.skillId),
      );
    },
    [answer, feedback, kind, loadNext, playChord, question, scope],
  );

  useMusicShortcuts(
    (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        playChord(question);
        return;
      }
      if (feedback) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < question.options.length) {
        e.preventDefault();
        finishAnswer(question.options[idx]!);
      }
    },
    { enabled: session.active && !modalOpen },
  );

  return (
    <DrillShell
      title="Chords"
      subtitle="Identify the chord by sight or by ear."
      mode={mode}
      session={session}
      onStart={() => {
        sprint.start();
        void loadNext();
      }}
      controls={
        <>
          <SegmentedPills
            value={kind}
            onChange={(v) => {
              setKind(v);
              if (mode === 'fsrs') void loadNext(v, scope);
            }}
            label="Chord task"
            size="sm"
            options={[
              { value: 'quality', label: 'Chord name' },
              { value: 'roman', label: 'Roman numeral' },
              { value: 'ear', label: 'By ear' },
            ]}
          />
          {kind !== 'roman' && (
            <SegmentedPills
              value={scope}
              onChange={(v) => {
                setScope(v);
                if (mode === 'fsrs') void loadNext(kind, v);
              }}
              label="Chord type"
              size="sm"
              options={[
                { value: 'triads', label: 'Triads' },
                { value: 'sevenths', label: '7th chords' },
                { value: 'both', label: 'Both' },
              ]}
            />
          )}
        </>
      }
      audioAction={
        <Button variant="secondary" size="sm" onClick={() => playChord(question)}>
          Play chord
        </Button>
      }
      stage={
        kind === 'ear' && !feedback ? (
          <ListenPrompt>Which chord do you hear?</ListenPrompt>
        ) : (
          <div className="flex w-full max-w-md flex-col items-center gap-1">
            {kind === 'roman' && question.key && (
              <div className="text-sm font-medium text-ink-soft">Key of {question.key.name}</div>
            )}
            <Stave
              clef={question.clef}
              fifths={question.key?.fifths ?? 0}
              events={[
                {
                  pitches: question.pitches,
                  beats: 4,
                  state: feedback ? (feedback.correct ? 'correct' : 'wrong') : 'default',
                },
              ]}
              ariaLabel="Chord on stave"
            />
          </div>
        )
      }
      answerArea={
        <div className="mx-auto grid max-w-xl grid-cols-2 gap-2 sm:grid-cols-4">
          {question.options.map((opt) => (
            <Button
              key={opt}
              data-correct={Boolean(feedback) && opt === question.answerLabel}
              variant="secondary"
              disabled={Boolean(feedback)}
              onClick={() => finishAnswer(opt)}
            >
              <span className="text-balance">{opt}</span>
            </Button>
          ))}
        </div>
      }
    />
  );
}
