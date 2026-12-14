import { PianoKeys } from '../ui/Piano';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { Stave } from '../notation/Stave';
import { pianoSynth } from '../audio/pianoSynth';
import {
  CLEFS,
  LETTERS,
  LETTER_SEMITONES,
  formatPitch,
  midiOf,
  pitchDiatonic,
  type ClefId,
  type Letter,
} from '../theory/pitch';
import { generateNoteReadingQuestion, type NoteReadingQuestion } from '../theory/noteReading';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

export function NoteReadingDrill(props: CommonDrillProps) {
  const { mode, modalOpen } = props;
  const [clef, setClef] = useState<ClefId>(
    (props.initialSkillId?.split(':')[1] as ClefId) ?? 'treble',
  );
  const [harder, setHarder] = useState(
    Boolean(props.initialSkillId && !props.initialSkillId.endsWith(':staff')),
  );
  const [question, setQuestion] = useState<NoteReadingQuestion>(() =>
    generateNoteReadingQuestion({ clef: 'treble', harder: false }),
  );

  const session = useDrillSession(
    props,
    'note-reading',
    `${CLEFS[clef].label} · ${harder ? 'Harder' : 'Easier'}`,
    60,
  );
  const { sprint, feedback, reset, answer } = session;

  const loadNext = useCallback(
    async (nextClef = clef, nextHarder = harder, excludeDiatonic?: number) => {
      const isCurrent = reset();
      if (mode === 'fsrs') {
        const due = await selectNextDueSkill({
          moduleId: 'note-reading',
          matches: (id) =>
            id.startsWith(`note:${nextClef}:`) && nextHarder !== id.endsWith(':staff'),
        });
        if (!isCurrent()) return;
        if (due) {
          const band = due.skillId.split(':')[2] as 'staff' | 'low' | 'high';
          setQuestion(
            generateNoteReadingQuestion({
              clef: nextClef,
              harder: nextHarder,
              band,
              excludeDiatonic,
            }),
          );
          return;
        }
      }
      setQuestion(
        generateNoteReadingQuestion({
          clef: nextClef,
          harder: nextHarder,
          band: nextHarder ? (Math.random() < 0.5 ? 'low' : 'high') : 'staff',
          excludeDiatonic,
        }),
      );
    },
    [reset, clef, harder, mode],
  );

  useEffect(() => {
    if (mode === 'fsrs') void loadNext();
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAnswer = useCallback(
    (letter: Letter) => {
      if (feedback) return;

      const correct = letter === question.pitch.letter;
      pianoSynth.playNote(midiOf(question.pitch), 0.55);

      answer(
        question.skillId,
        {
          correct,
          summary: correct
            ? `Correct — ${formatPitch(question.pitch, true)}`
            : `Expected ${formatPitch(question.pitch, true)}`,
          detail: `${CLEFS[question.clef].label} clef`,
        },
        () => void loadNext(clef, harder, pitchDiatonic(question.pitch)),
      );
    },
    [answer, clef, feedback, harder, loadNext, question],
  );

  useMusicShortcuts(
    (e) => {
      if (feedback) return;
      const upper = e.key.toUpperCase() as Letter;
      if (LETTERS.includes(upper)) {
        e.preventDefault();
        handleAnswer(upper);
      } else if (e.key === ' ') {
        e.preventDefault();
        pianoSynth.playNote(midiOf(question.pitch), 0.6);
      }
    },
    { enabled: session.active && !modalOpen },
  );

  return (
    <DrillShell
      title="Note Reading"
      subtitle="Which note is on the stave?"
      mode={mode}
      session={session}
      onStart={() => {
        sprint.start();
        void loadNext();
      }}
      controls={
        <>
          <SegmentedPills
            value={clef}
            onChange={(next) => {
              setClef(next);
              void loadNext(next, harder);
            }}
            label="Clef"
            size="sm"
            options={[
              { value: 'treble', label: 'Treble' },
              { value: 'bass', label: 'Bass' },
              { value: 'alto', label: 'Alto' },
              { value: 'tenor', label: 'Tenor' },
            ]}
          />
          <SegmentedPills
            value={harder ? 'harder' : 'easier'}
            onChange={(next) => {
              const isHard = next === 'harder';
              setHarder(isHard);
              void loadNext(clef, isHard);
            }}
            label="Range"
            size="sm"
            options={[
              { value: 'easier', label: 'Stave' },
              { value: 'harder', label: 'Ledger lines' },
            ]}
          />
        </>
      }
      stage={
        <div className="w-full max-w-md">
          <Stave
            clef={question.clef}
            events={[
              {
                pitches: [question.pitch],
                beats: 4,
                state: feedback ? (feedback.correct ? 'correct' : 'wrong') : 'default',
              },
            ]}
            ariaLabel={`Note on ${CLEFS[question.clef].label} stave`}
          />
        </div>
      }
      audioAction={
        <Button onClick={() => pianoSynth.playNote(midiOf(question.pitch), 0.6)}>Play pitch</Button>
      }
      answerArea={
        <PianoKeys
          active={feedback ? LETTER_SEMITONES[question.pitch.letter] : undefined}
          disabled={Boolean(feedback)}
          onPlay={(_, letter) => handleAnswer(letter)}
        />
      }
    />
  );
}
