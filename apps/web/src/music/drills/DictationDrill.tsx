import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { BRAVURA_GLYPHS } from '../notation/bravura';
import { Stave } from '../notation/Stave';
import { pianoSynth, type ScheduledTone } from '../audio/pianoSynth';
import {
  checkDictationNotes,
  generateDictationQuestion,
  type DictationFocus,
  type DictationQuestion,
  type NoteDurationBeats,
} from '../theory/dictation';
import type { KeyMode } from '../theory/keys';
import {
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

const BEAT_SEC = 0.54;
const DURATIONS: readonly NoteDurationBeats[] = [0.5, 1, 1.5, 2];

function RhythmSymbol({ beats }: { beats: NoteDurationBeats }) {
  const head = BRAVURA_GLYPHS[beats === 2 ? 'half' : 'black']!;
  return (
    <svg width="26" height="30" viewBox="0 0 26 30" fill="currentColor" aria-hidden="true">
      <path transform="translate(4 24) scale(.03 -.03)" d={head.d} />
      <path d="M12.5 24V2" stroke="currentColor" strokeWidth="1.3" />
      {beats === 0.5 && (
        <path d={BRAVURA_GLYPHS.flagUp!.d} transform="translate(12.5 2) scale(.03 -.03)" />
      )}
      {beats === 1.5 && <circle cx="17" cy="23" r="1.5" />}
    </svg>
  );
}

export function DictationDrill(props: CommonDrillProps) {
  const { mode, modalOpen } = props;
  const [focus, setFocus] = useState<DictationFocus>(
    (props.initialSkillId?.split(':')[1] as DictationFocus) ?? 'notes',
  );
  const [modeFilter, setModeFilter] = useState<'both' | KeyMode>('both');
  const [question, setQuestion] = useState<DictationQuestion>(() =>
    generateDictationQuestion({ focus: 'notes', modeFilter: 'both' }),
  );
  const [userPitches, setUserPitches] = useState<SpelledPitch[]>(() =>
    question.targetIndices.map(() => ({
      letter: question.key.tonicLetter,
      accidental: question.key.tonicAccidental,
      octave: 4,
    })),
  );
  const [userBeats, setUserBeats] = useState<NoteDurationBeats[]>(() =>
    question.targetIndices.map((idx) => question.melody[idx]!.beats),
  );
  const [cursor, setCursor] = useState(0);
  const [results, setResults] = useState<boolean[] | null>(null);

  const session = useDrillSession(props, 'dictation', `${focus} · ${modeFilter}`, 120);
  const { sprint, feedback, reset, answer } = session;

  const playPhrase = useCallback((q: DictationQuestion, barsOnly?: 'middle') => {
    const events: ScheduledTone[] = [];
    let t = 0;
    for (let bar = 0; bar < 4; bar++) {
      if (barsOnly === 'middle' && bar !== 1 && bar !== 2) continue;
      const bassMidi = midiOf(q.bassByBar[bar]!);
      events.push({
        midis: [bassMidi],
        atSec: t,
        durationSec: q.beatsPerBar * BEAT_SEC * 0.9,
        gain: 0.14,
      });
      for (const note of q.melody) {
        if (note.bar !== bar) continue;
        events.push({
          midis: [midiOf(note.pitch)],
          atSec: t,
          durationSec: note.beats * BEAT_SEC * 0.92,
          gain: 0.24,
        });
        t += note.beats * BEAT_SEC;
      }
    }
    pianoSynth.playSequence(events);
  }, []);

  const playAnswer = useCallback(() => {
    let t = 0;
    const events: ScheduledTone[] = userPitches.map((p, i) => {
      const beats =
        focus === 'notes' ? question.melody[question.targetIndices[i]!]!.beats : userBeats[i]!;
      const ev: ScheduledTone = {
        midis: [midiOf(p)],
        atSec: t,
        durationSec: beats * BEAT_SEC * 0.92,
      };
      t += beats * BEAT_SEC;
      return ev;
    });
    pianoSynth.playSequence(events);
  }, [focus, question, userBeats, userPitches]);

  const loadNext = useCallback(
    async (nextFocus = focus, nextModeFilter = modeFilter, excludeId?: string) => {
      pianoSynth.stopAll();
      const isCurrent = reset();
      setResults(null);
      setCursor(0);

      let nextQ: DictationQuestion;
      if (mode === 'fsrs') {
        const due = await selectNextDueSkill({
          moduleId: 'dictation',
          excludeId,
          matches: (id) =>
            id.startsWith(`dict:${nextFocus}:`) &&
            (nextModeFilter === 'both' || id.endsWith(':' + nextModeFilter)),
        });
        if (!isCurrent()) return;
        if (due) {
          const [, f, m] = due.skillId.split(':') as [string, DictationFocus, KeyMode];
          nextQ = generateDictationQuestion({ focus: f, modeFilter: m });
        } else {
          nextQ = generateDictationQuestion({ focus: nextFocus, modeFilter: nextModeFilter });
        }
      } else {
        nextQ = generateDictationQuestion({ focus: nextFocus, modeFilter: nextModeFilter });
      }
      setQuestion(nextQ);
      setUserPitches(
        nextQ.targetIndices.map((idx) =>
          nextQ.focus === 'rhythm'
            ? nextQ.melody[idx]!.pitch
            : { letter: nextQ.key.tonicLetter, accidental: nextQ.key.tonicAccidental, octave: 4 },
        ),
      );
      setUserBeats(
        nextQ.targetIndices.map((idx) => (nextQ.focus === 'notes' ? nextQ.melody[idx]!.beats : 1)),
      );
      playPhrase(nextQ);
    },
    [reset, focus, mode, modeFilter, playPhrase],
  );

  useEffect(() => {
    if (mode === 'fsrs') void loadNext();
    return () => pianoSynth.stopAll();
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const nudgePitch = useCallback(
    (delta: number) => {
      if (question.focus === 'rhythm') return;
      setUserPitches((prev) =>
        prev.map((p, i) => {
          if (i !== cursor) return p;
          const nextStep = Math.max(-2, Math.min(11, staffStep(p, 'treble') + delta));
          return pitchFromStaffStep(nextStep, 'treble', p.accidental);
        }),
      );
    },
    [cursor, question.focus],
  );

  const setAcc = useCallback(
    (acc: Accidental) => {
      if (question.focus === 'rhythm') return;
      setUserPitches((prev) => prev.map((p, i) => (i === cursor ? { ...p, accidental: acc } : p)));
    },
    [cursor, question.focus],
  );

  const setBeat = useCallback(
    (beats: NoteDurationBeats) => {
      if (question.focus === 'notes') return;
      setUserBeats((prev) => prev.map((b, i) => (i === cursor ? beats : b)));
    },
    [cursor, question.focus],
  );

  const handleCheck = useCallback(() => {
    if (feedback) return;
    const expected = question.targetIndices.map((idx) => question.melody[idx]!);
    const perNote = checkDictationNotes(expected, userPitches, userBeats, question.focus);
    const correctCount = perNote.filter(Boolean).length;
    const allRight = correctCount === perNote.length;
    setResults(perNote);

    const summary = allRight
      ? 'Spot on — every note matches'
      : `${correctCount} of ${perNote.length} notes correct`;

    answer(
      question.id,
      {
        correct: allRight,
        summary,
        detail: allRight
          ? undefined
          : 'The stave shows the correct phrase. Red notes mark the changes.',
      },
      () => void loadNext(focus, modeFilter, question.id),
    );
  }, [answer, feedback, focus, loadNext, modeFilter, question, userBeats, userPitches]);

  useMusicShortcuts(
    (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        playPhrase(question);
        return;
      }
      if (!feedback) {
        const duration = DURATIONS[Number(e.key) - 1];
        if (duration && question.focus !== 'notes') {
          e.preventDefault();
          setBeat(duration);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setCursor((c) => Math.max(0, c - 1));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setCursor((c) => Math.min(userPitches.length - 1, c + 1));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          nudgePitch(1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          nudgePitch(-1);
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

  const targetMap = new Map(question.targetIndices.map((melodyIdx, pos) => [melodyIdx, pos]));
  const staveEvents = question.melody.map((note, idx) => {
    const pos = targetMap.get(idx);
    const nextNote = question.melody[idx + 1];
    const barlineAfter = Boolean(nextNote && nextNote.bar !== note.bar);
    if (pos === undefined) {
      return {
        pitches: [note.pitch],
        beats: note.beats,
        state: 'muted' as const,
        barlineAfter,
      };
    }
    return {
      pitches: [feedback ? note.pitch : userPitches[pos]!],
      beats: feedback || question.focus === 'notes' ? note.beats : userBeats[pos]!,
      state: results
        ? results[pos]
          ? ('correct' as const)
          : ('wrong' as const)
        : pos === cursor
          ? ('active' as const)
          : ('default' as const),
      barlineAfter,
    };
  });

  return (
    <DrillShell
      title="Dictation"
      subtitle="Complete bars 2 and 3 of a four-bar phrase by ear."
      mode={mode}
      session={session}
      onStart={() => {
        sprint.start();
        void loadNext();
      }}
      controls={
        <>
          <SegmentedPills
            value={focus}
            onChange={(v) => {
              setFocus(v);
              if (mode === 'fsrs') void loadNext(v, modeFilter);
            }}
            label="Dictation focus"
            size="sm"
            options={[
              { value: 'notes', label: 'Pitch' },
              { value: 'rhythm', label: 'Rhythm' },
              { value: 'both', label: 'Pitch & rhythm' },
            ]}
          />
          <SegmentedPills
            value={modeFilter}
            onChange={(v) => {
              setModeFilter(v);
              if (mode === 'fsrs') void loadNext(focus, v);
            }}
            label="Tonality"
            size="sm"
            options={[
              { value: 'both', label: 'Major & minor' },
              { value: 'major', label: 'Major only' },
              { value: 'minor', label: 'Minor only' },
            ]}
          />
        </>
      }
      audioAction={
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => playPhrase(question)}>
            Whole phrase
          </Button>
          <Button variant="ghost" size="sm" onClick={() => playPhrase(question, 'middle')}>
            Bars 2–3
          </Button>
          <Button variant="ghost" size="sm" onClick={playAnswer}>
            My answer
          </Button>
        </div>
      }
      stage={
        <div className="w-full max-w-2xl">
          <div className="mb-1 text-center text-xs text-ink-faint">
            {question.key.name} in {question.beatsPerBar}/4
          </div>
          <Stave
            clef="treble"
            fifths={question.key.fifths}
            timeSignature={[question.beatsPerBar, 4]}
            events={staveEvents}
            selectedIndex={feedback ? undefined : question.targetIndices[cursor]}
            onEventClick={
              feedback
                ? undefined
                : (idx) => {
                    const pos = targetMap.get(idx);
                    if (pos !== undefined) setCursor(pos);
                  }
            }
            onStepClick={
              feedback || question.focus === 'rhythm'
                ? undefined
                : (step, index) => {
                    const selected = index === undefined ? undefined : targetMap.get(index);
                    if (selected === undefined) return;
                    setUserPitches((prev) =>
                      prev.map((p, i) =>
                        i === selected ? pitchFromStaffStep(step, 'treble', p.accidental) : p,
                      ),
                    );
                  }
            }
            width={660}
            height={145}
            ariaLabel="Four-bar dictation stave"
          />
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
            onClick={() => setCursor((c) => Math.min(userPitches.length - 1, c + 1))}
          >
            Next
          </Button>
          {question.focus !== 'rhythm' && (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(feedback)}
                aria-label="Lower pitch"
                onClick={() => nudgePitch(-1)}
              >
                ↓
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(feedback)}
                aria-label="Raise pitch"
                onClick={() => nudgePitch(1)}
              >
                ↑
              </Button>
              <Button
                variant={userPitches[cursor]?.accidental === -1 ? 'primary' : 'secondary'}
                size="sm"
                disabled={Boolean(feedback)}
                aria-label="Flat"
                onClick={() => setAcc(-1)}
              >
                ♭
              </Button>
              <Button
                variant={userPitches[cursor]?.accidental === 0 ? 'primary' : 'secondary'}
                size="sm"
                disabled={Boolean(feedback)}
                aria-label="Natural"
                onClick={() => setAcc(0)}
              >
                ♮
              </Button>
              <Button
                variant={userPitches[cursor]?.accidental === 1 ? 'primary' : 'secondary'}
                size="sm"
                disabled={Boolean(feedback)}
                aria-label="Sharp"
                onClick={() => setAcc(1)}
              >
                ♯
              </Button>
            </>
          )}
          {question.focus !== 'notes' &&
            DURATIONS.map((b) => (
              <Button
                key={b}
                aria-label={b + (b === 1 ? ' beat' : ' beats')}
                variant={userBeats[cursor] === b ? 'primary' : 'secondary'}
                size="sm"
                disabled={Boolean(feedback)}
                onClick={() => setBeat(b)}
              >
                <RhythmSymbol beats={b} />
              </Button>
            ))}
          <Button size="sm" disabled={Boolean(feedback)} variant="primary" onClick={handleCheck}>
            Check
          </Button>
        </div>
      }
    />
  );
}
