import { PianoKeys, pianoPitchNames } from '../ui/Piano';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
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
import { DrillShell } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

const DEFAULT_CURSOR_PC = LETTER_SEMITONES.F;

/** One note moves along the stave to its next place, unless the clef changed. */
function useSlidingNote(question: NoteReadingQuestion) {
  const stave = useRef<HTMLDivElement>(null);
  const last = useRef<{ clef: ClefId; y: number } | undefined>(undefined);
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  useLayoutEffect(() => {
    const note = [...(stave.current?.querySelectorAll('svg > g') ?? [])].at(-1);
    const head = note?.querySelector('path, ellipse')?.getAttribute('transform');
    const y = Number(/translate\([^,]+,([\d.-]+)/.exec(head ?? '')?.[1]);
    const from = last.current;
    last.current = Number.isNaN(y) ? undefined : { clef: question.clef, y };
    if (!note || !last.current || !from || from.clef !== question.clef || !m) return;
    note.animate([{ transform: `translateY(${from.y - y}px)` }, { transform: 'none' }], {
      duration: 340 * m,
      easing: 'cubic-bezier(.3, 1.35, .4, 1)',
    });
  }, [question, m]);
  return stave;
}

export function NoteReadingDrill(props: CommonDrillProps) {
  const { mode } = props;
  const [clef, setClef] = useState<ClefId>('treble');
  const [harder, setHarder] = useState(false);
  const [question, setQuestion] = useState<NoteReadingQuestion>(() =>
    generateNoteReadingQuestion({ clef: 'treble', harder: false }),
  );
  const [cursor, setCursor] = useState(DEFAULT_CURSOR_PC);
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
  const { feedback, locked, reset, answer, nextSkill } = session;
  const stave = useSlidingNote(question);

  const loadNext = useCallback(
    async (previous?: NoteReadingQuestion) => {
      window.clearTimeout(wrongTimer.current);
      setWrongKey(undefined);
      setCursor(DEFAULT_CURSOR_PC);
      const isCurrent = reset();

      if (mode === 'fsrs') {
        const due = await nextSkill({ excludeId: previous?.skillId });
        if (!isCurrent()) return;
        if (due) {
          const [, dueClef, band] = due.skillId.split(':') as [
            string,
            ClefId,
            'staff' | 'low' | 'high',
          ];
          setQuestion(generateNoteReadingQuestion({ clef: dueClef, harder, band, previous }));
          return;
        }
      }
      setQuestion(generateNoteReadingQuestion({ clef, harder, previous }));
    },
    [reset, clef, harder, mode, nextSkill],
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

      if (!correct) {
        setWrongKey(keyIndex);
        window.clearTimeout(wrongTimer.current);
        if (mode === 'timed')
          wrongTimer.current = window.setTimeout(() => setWrongKey(undefined), 350);
      }

      const summary = correct || mode === 'fsrs' ? formatPitch(question.pitch, true) : 'Try again';

      const detail = !correct && mode === 'fsrs' ? noteReadingMistakeHint(question) : undefined;

      answer(
        question.skillId,
        {
          correct,
          review: correct
            ? undefined
            : {
                title: formatPitch(question.pitch, true) + ' · ' + CLEFS[question.clef].label,
                guess: pianoPitchNames[pitchClass],
                example: (
                  <>
                    <Stave
                      clef={question.clef}
                      fifths={question.fifths}
                      events={[{ pitches: [question.pitch], beats: 4 }]}
                      ariaLabel="Missed note"
                    />
                    <p>{noteReadingMistakeHint(question)}</p>
                  </>
                ),
              },
          summary,
          detail,
        },
        () => void loadNext(question),
      );
    },
    [answer, loadNext, locked, mode, question],
  );

  useMusicShortcuts(
    (e) => {
      if (locked) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCursor((c) => Math.max(0, c - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCursor((c) => Math.min(11, c + 1));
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
          handleAnswer(LETTER_SEMITONES[upper]);
        }
      }
    },
    { enabled: session.active && !session.modalOpen && !locked },
  );

  return (
    <DrillShell
      question="Which note is this?"
      mode={mode}
      session={session}
      onStart={() => loadNext()}
      controls={
        <>
          {mode === 'timed' && (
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
          )}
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
        <div ref={stave}>
          <Stave
            clef={question.clef}
            fifths={question.fifths}
            width={600}
            height={186}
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
        <Button
          variant="secondary"
          onClick={() => pianoSynth.playNote(midiOf(question.pitch), 0.6)}
        >
          Play note
        </Button>
      }
      answerArea={
        <PianoKeys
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
