import { PianoKeys } from '../ui/Piano';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  type ClefId,
  type Letter,
} from '../theory/pitch';
import {
  generateNoteReadingQuestion,
  noteReadingMistakeHint,
  type NoteReadingQuestion,
} from '../theory/noteReading';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

const KEYBOARD_OCTAVES = 2;
const MAX_KEY_INDEX = KEYBOARD_OCTAVES * 12 - 1;
const DEFAULT_CURSOR_KEY = 12; // Middle C on the two-octave keyboard

export function NoteReadingDrill(props: CommonDrillProps) {
  const { mode } = props;
  const [clef, setClef] = useState<ClefId>(
    (props.initialSkillId?.split(':')[1] as ClefId) ?? 'treble',
  );
  const [harder, setHarder] = useState(
    Boolean(props.initialSkillId && !props.initialSkillId.endsWith(':staff')),
  );
  const [question, setQuestion] = useState<NoteReadingQuestion>(() =>
    generateNoteReadingQuestion({ clef: 'treble', harder: false }),
  );
  const [cursor, setCursor] = useState(DEFAULT_CURSOR_KEY);
  const [wrongKey, setWrongKey] = useState<number | undefined>(undefined);
  const wrongTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(wrongTimer.current), []);

  const session = useDrillSession(
    props,
    'note-reading',
    `${CLEFS[clef].label} · ${harder ? 'Harder' : 'Easier'}`,
    60,
    { retryOnWrong: true },
  );
  const { feedback, locked, reset, answer } = session;

  const loadNext = useCallback(
    async (
      nextClef = clef,
      nextHarder = harder,
      previous?: Pick<NoteReadingQuestion, 'step' | 'shownAccidental'>,
    ) => {
      window.clearTimeout(wrongTimer.current);
      setWrongKey(undefined);
      setCursor(DEFAULT_CURSOR_KEY);
      const isCurrent = reset();

      if (mode === 'fsrs') {
        const due = await selectNextDueSkill({
          moduleId: 'note-reading',
          matches: (id) => id.startsWith(`note:${nextClef}:`),
        });
        if (!isCurrent()) return;
        if (due) {
          const band = due.skillId.split(':')[2] as 'staff' | 'low' | 'high';
          setQuestion(
            generateNoteReadingQuestion({
              clef: nextClef,
              harder: nextHarder,
              band,
              previous,
            }),
          );
          return;
        }
      }
      setQuestion(
        generateNoteReadingQuestion({
          clef: nextClef,
          harder: nextHarder,
          previous,
        }),
      );
    },
    [reset, clef, harder, mode],
  );

  const handleAnswer = useCallback(
    (keyIndex: number) => {
      if (locked) return;
      setCursor(keyIndex);

      const pitchClass = ((keyIndex % 12) + 12) % 12;
      const correct = pitchClass === question.pitchClass;
      if (correct || mode === 'fsrs') {
        pianoSynth.playNote(midiOf(question.pitch), 0.55);
      }

      if (!correct && mode === 'timed') {
        setWrongKey(keyIndex);
        window.clearTimeout(wrongTimer.current);
        wrongTimer.current = window.setTimeout(() => setWrongKey(undefined), 350);
      }

      const summary = correct
        ? `Correct — ${formatPitch(question.pitch, true)}`
        : mode === 'timed'
          ? 'Incorrect (−5) — try again'
          : `Expected ${formatPitch(question.pitch, true)}`;

      const detail = !correct && mode === 'fsrs' ? noteReadingMistakeHint(question) : undefined;

      answer(
        question.skillId,
        {
          correct,
          summary,
          detail,
        },
        () =>
          void loadNext(clef, harder, {
            step: question.step,
            shownAccidental: question.shownAccidental,
          }),
      );
    },
    [answer, clef, harder, loadNext, locked, mode, question],
  );

  useMusicShortcuts(
    (e) => {
      if (locked) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCursor((c) => Math.max(0, c - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCursor((c) => Math.min(MAX_KEY_INDEX, c + 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleAnswer(cursor);
      } else if (e.key === ' ') {
        e.preventDefault();
        pianoSynth.playNote(midiOf(question.pitch), 0.6);
      } else {
        const upper = e.key.toUpperCase() as Letter;
        if (LETTERS.includes(upper)) {
          e.preventDefault();
          const pc = LETTER_SEMITONES[upper];
          const nearest = Math.abs(pc + 12 - cursor) < Math.abs(pc - cursor) ? pc + 12 : pc;
          handleAnswer(nearest);
        }
      }
    },
    { enabled: session.active && !session.modalOpen && !locked },
  );

  return (
    <DrillShell
      title="Note Reading"
      subtitle="Which note is on the stave?"
      mode={mode}
      session={session}
      onStart={() => void loadNext()}
      controls={
        <>
          <SegmentedPills
            value={clef}
            onChange={setClef}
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
              setHarder(next === 'harder');
            }}
            label="Difficulty"
            size="sm"
            options={[
              { value: 'easier', label: 'Easier' },
              { value: 'harder', label: 'Harder' },
            ]}
          />
        </>
      }
      stage={
        <div className="w-full max-w-md">
          <Stave
            clef={question.clef}
            fifths={question.fifths}
            height={harder ? 196 : 148}
            events={[
              {
                pitches: [question.pitch],
                beats: 4,
                state: locked ? (feedback?.correct ? 'correct' : 'wrong') : 'default',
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
          octaves={KEYBOARD_OCTAVES}
          active={locked ? question.pitchClass : undefined}
          cursor={locked ? undefined : cursor}
          wrong={wrongKey}
          disabled={locked}
          onPlay={(semitone) => handleAnswer(semitone)}
        />
      }
    />
  );
}
