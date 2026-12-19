import { Button } from '../../components/ui/Button';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { BRAVURA_GLYPHS } from '../notation/bravura';
import { pianoSynth } from '../audio/pianoSynth';
import { useState, useRef, useEffect } from 'react';
import { TranspositionStave } from '../notation/TranspositionStave';
import {
  printPartNotes,
  nearestStaffStepForLetter,
  type TranspositionAccidental,
} from '../theory/transposition';
import {
  generateDictationQuestion,
  initialEntries,
  markAnswer,
  readEntries,
  playback,
  beatSeconds,
  type DictationQuestion,
  type DictationFocus,
  type Entry,
} from '../theory/dictation';
import type { Letter } from '../theory/pitch';
import { selectNextDueSkill } from '../store/musicDb';
import { DrillShell } from '../ui/DrillShell';
import { useMusicShortcuts } from '../ui/useMusicShortcuts';
import { useDrillSession, type CommonDrillProps } from '../ui/useDrillSession';

function RhythmSymbol({ beats }: { beats: number }) {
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
type Notes = DictationQuestion['melody'];
interface Mistake {
  q: DictationQuestion;
  first: Notes;
  attempts: number;
}
const durations = [0.5, 1, 2];
const accidentals = ['#', 'b', 'n', ''] as const;

function Score({
  q,
  notes,
  bar,
  label,
  editor = false,
  selected,
  onPlace,
}: {
  q: DictationQuestion;
  notes: Notes;
  bar: number;
  label: string;
  editor?: boolean;
  selected?: number;
  onPlace?: (index: number, step: number) => void;
}) {
  const offset = editor ? 1 : 0;
  return (
    <TranspositionStave
      clef="treble"
      fifths={q.key.fifths}
      alignedSigCount={Math.abs(q.key.fifths)}
      timeSig={q.timeSig}
      notes={notes}
      rhythm={notes.map((n) => n.dur)}
      bars={{
        count: editor ? 2 : 4,
        positions: notes.map((n) => (n.bar - offset) * q.bpb + n.start),
        highlight: bar - offset,
      }}
      interactive={!!onPlace && notes.length > 0}
      selectedIndex={selected ?? null}
      onPlaceNote={onPlace}
      ariaLabel={label}
      className={editor ? 'dict-edit' : 'dict-overview'}
    />
  );
}

export function DictationDrill(props: CommonDrillProps) {
  const { mode } = props;
  const [focus, setFocus] = useState<DictationFocus>(
    (props.initialSkillId?.split(':')[1] as DictationFocus) ?? 'notes',
  );
  const [modeFilter, setModeFilter] = useState<'both' | 'major'>('both');
  const [q, setQuestion] = useState(() => generateDictationQuestion({ focus, modeFilter }));
  const [entries, setEntries] = useState<Entry[]>([]);
  const [cursor, setCursor] = useState(0);
  const advanceLetter = useRef(false);
  const [mistakes, setMistakes] = useState<Mistake[]>([]);
  const [playing, setPlaying] = useState<{ q: DictationQuestion; bar: number } | null>(null);
  const timers = useRef<number[]>([]);
  const taskLabel = { notes: 'Pitch', rhythm: 'Rhythm', both: 'Pitch & rhythm' }[focus];
  const session = useDrillSession(props, 'dictation', taskLabel, 300, {
    retryOnWrong: true,
    retryForMastery: true,
  });
  const { locked, feedback } = session;
  function stop() {
    timers.current.forEach(window.clearTimeout);
    timers.current = [];
    pianoSynth.stopAll();
  }
  useEffect(() => () => stop(), []);
  useEffect(() => {
    if (!session.active) {
      stop();
      setPlaying(null);
    }
  }, [session.active]);
  function play(question: DictationQuestion, notes = question.melody, middle = false) {
    stop();
    pianoSynth.playSequence(playback(question, notes, middle));
    const from = middle ? 1 : 0;
    const end = middle ? 3 : 4;
    for (let bar = from; bar <= end; bar++)
      timers.current.push(
        window.setTimeout(
          () => setPlaying(bar === end ? null : { q: question, bar }),
          30 + (bar - from) * question.bpb * beatSeconds * 1000,
        ),
      );
  }
  async function loadNext(excludeId?: string) {
    stop();
    const current = session.reset();
    const due =
      mode === 'fsrs'
        ? await selectNextDueSkill({
            moduleId: 'dictation',
            excludeId,
            matches: (id) =>
              id.startsWith('dict:' + focus + ':') &&
              (modeFilter === 'both' || id.endsWith(':major')),
          })
        : null;
    if (!current()) return;
    const next = generateDictationQuestion({
      focus,
      modeFilter: due ? (due.skillId.endsWith(':minor') ? 'minor' : 'major') : modeFilter,
    });
    setQuestion(next);
    setEntries(initialEntries(next));
    setCursor(0);
    advanceLetter.current = false;
    play(next);
  }
  const pitch = q.focus !== 'rhythm';
  const rhythm = q.focus !== 'notes';
  const notes = readEntries(q, entries);
  const result = markAnswer(q, notes);
  const visible = feedback ? result.marked : notes;
  const whole = [
    ...q.melody.filter((n) => n.bar === 0),
    ...visible,
    ...q.melody.filter((n) => n.bar === 3),
  ];
  const used = entries.reduce((s, n) => s + n.dur, 0);
  const left = used === 2 * q.bpb ? 0 : q.bpb - (used % q.bpb);
  const complete = !left && (!pitch || entries.every((n) => n.step !== null));
  const last = entries.at(-1);
  const dotted = last?.dur === 1.5 || last?.dur === 3;
  const canDot =
    last && (dotted || (last.dur !== 0.5 && used % q.bpb !== 0 && left >= last.dur / 2));
  const selected = entries[cursor];
  function edit(next: Entry[]) {
    if (locked) return;
    session.clearFeedback();
    setEntries(next);
  }
  function update(index: number, change: Partial<Entry>) {
    edit(entries.map((n, i) => (i === index ? { ...n, ...change } : n)));
  }
  function select(i: number) {
    advanceLetter.current = false;
    setCursor(Math.max(0, Math.min(entries.length - 1, i)));
  }
  function append(dur: number) {
    if (!rhythm || dur > left) return;
    const step = pitch ? (last?.step ?? q.melody.filter((n) => n.bar === 0).at(-1)!.step) : null;
    edit([...entries, { dur, step, acc: '' }]);
    advanceLetter.current = false;
    setCursor(entries.length);
  }
  function undo() {
    if (!rhythm || !last) return;
    edit(entries.slice(0, -1));
    select(Math.min(cursor, entries.length - 2));
  }
  function dot() {
    if (rhythm && canDot)
      update(entries.length - 1, { dur: dotted ? last.dur / 1.5 : last.dur * 1.5 });
  }
  function accidental(acc: TranspositionAccidental) {
    if (pitch && selected && selected.step !== null)
      update(cursor, { acc: selected.acc === acc ? '' : acc });
  }
  function move(delta: number) {
    if (pitch && selected)
      update(cursor, { step: Math.max(-6, Math.min(14, (selected.step ?? 4) + delta)) });
  }
  function check() {
    if (!complete || locked) return;
    if (!result.correct)
      setMistakes((old) =>
        old[0]?.q === q
          ? [{ ...old[0], attempts: old[0].attempts + 1 }, ...old.slice(1)]
          : [{ q, first: result.marked, attempts: 1 }, ...old],
      );
    session.answer(
      q.id,
      {
        correct: result.correct,
        summary: result.correct
          ? 'Correct'
          : result.wrong + ' incorrect ' + (result.wrong === 1 ? 'note' : 'notes'),
        detail: result.octaves ? result.octaves + ' in the wrong octave.' : undefined,
      },
      () => void loadNext(q.id),
    );
  }
  useMusicShortcuts(
    (e) => {
      const actions: Record<string, () => void> = {
        ' ': () => play(q),
        Enter: check,
        ArrowLeft: () => select(cursor - 1),
        ArrowRight: () => select(cursor + 1),
        ArrowUp: () => move(1),
        ArrowDown: () => move(-1),
        '#': () => accidental('#'),
        '+': () => accidental('#'),
        '-': () => accidental('b'),
        n: () => accidental('n'),
        '=': () => accidental('n'),
        '0': () => accidental(''),
        Backspace: undo,
        '.': dot,
      };
      if (actions[e.key]) {
        e.preventDefault();
        actions[e.key]!();
      } else if (pitch && selected && /^[a-g]$/i.test(e.key)) {
        e.preventDefault();
        const i = advanceLetter.current ? Math.min(cursor + 1, entries.length - 1) : cursor;
        const prev = entries
          .slice(0, i)
          .reverse()
          .find((n) => n.step !== null)?.step;
        const ref = (advanceLetter.current ? prev : null) ?? entries[i]!.step ?? prev ?? 4;
        update(i, {
          step: nearestStaffStepForLetter(e.key.toUpperCase() as Letter, 'treble', ref),
          acc: '',
        });
        setCursor(i);
        advanceLetter.current = true;
      }
    },
    { enabled: session.active && !locked && !session.modalOpen },
  );
  const reviewable =
    session.active && !locked && mistakes[0]?.q === q ? mistakes.slice(1) : mistakes;
  const bar = playing?.q === q ? playing.bar : -1;
  return (
    <DrillShell
      title="Dictation"
      subtitle="Complete bars 2 and 3 of a four-bar phrase by ear."
      mode={mode}
      session={session}
      optionsKey={focus + modeFilter}
      onStart={() => {
        setMistakes([]);
        void loadNext();
      }}
      controls={
        <>
          <SegmentedPills
            value={focus}
            onChange={setFocus}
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
            onChange={setModeFilter}
            label="Tonality"
            size="sm"
            options={[
              { value: 'both', label: 'Major & minor' },
              { value: 'major', label: 'Major only' },
            ]}
          />
        </>
      }
      stage={
        <div className="dict-stage">
          <p>
            {q.key.name} · {q.timeSig} ·{' '}
            {pitch
              ? rhythm
                ? 'Write the notes and rhythm of bars 2–3'
                : 'Place the pitches in bars 2–3'
              : 'Build the rhythm of bars 2–3'}
          </p>
          <Score q={q} notes={whole} bar={bar} label="Whole phrase" />
          {!pitch && (
            <div className="dict-bank">
              Given pitches
              <TranspositionStave
                pitchBank
                clef="treble"
                fifths={q.key.fifths}
                alignedSigCount={Math.abs(q.key.fifths)}
                timeSig={q.timeSig}
                rhythm={q.pool.map(() => 1)}
                notes={q.pool.map(
                  (n) =>
                    printPartNotes(
                      { clef: 'treble', fifths: q.key.fifths, notes: [n] },
                      q.timeSig,
                      [1],
                    )[0]!,
                )}
                ariaLabel="Given pitches"
              />
            </div>
          )}
          <Score
            editor
            q={q}
            notes={visible}
            bar={rhythm && left ? 1 + Math.floor(used / q.bpb) : -1}
            label="Bars 2–3"
            selected={cursor}
            onPlace={
              pitch && !locked
                ? (i, step) => {
                    select(i);
                    update(i, { step });
                  }
                : undefined
            }
          />
        </div>
      }
      audioAction={
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => play(q)}>
            Play phrase
          </Button>
          <Button variant="ghost" onClick={() => play(q, q.melody, true)}>
            Play middle
          </Button>
          <Button variant="ghost" disabled={!complete} onClick={() => play(q, whole)}>
            Play mine
          </Button>
        </div>
      }
      answerArea={
        <div className="dict-tools">
          <div className="flex flex-wrap justify-center gap-2">
            {rhythm && (
              <>
                {durations.map((d, i) => (
                  <Button
                    key={d}
                    variant="secondary"
                    aria-label={['Quaver', 'Crotchet', 'Minim'][i]}
                    disabled={locked || d > left}
                    onClick={() => append(d)}
                  >
                    <RhythmSymbol beats={d} />
                  </Button>
                ))}
                <Button
                  variant="secondary"
                  disabled={!canDot || locked}
                  aria-pressed={dotted}
                  onClick={dot}
                >
                  Dot
                </Button>
                <Button variant="secondary" disabled={!last || locked} onClick={undo}>
                  Undo
                </Button>
              </>
            )}
            {pitch && (
              <>
                {accidentals.map((acc, i) => (
                  <Button
                    variant="secondary"
                    key={acc}
                    aria-label={['Sharp', 'Flat', 'Natural', 'Clear accidental'][i]}
                    disabled={locked || !selected || selected.step === null}
                    aria-pressed={selected && selected.step !== null && selected.acc === acc}
                    onClick={() => accidental(acc)}
                  >
                    {['♯', '♭', '♮', 'Clear'][i]}
                  </Button>
                ))}
                {[-1, 1].map((d) => (
                  <Button
                    key={d}
                    variant="secondary"
                    aria-label={d === 1 ? 'Move up' : 'Move down'}
                    disabled={!selected || locked}
                    onClick={() => move(d)}
                  >
                    {d === 1 ? '↑' : '↓'}
                  </Button>
                ))}
              </>
            )}
          </div>
          <Button disabled={!complete || locked} onClick={check}>
            Check
          </Button>
        </div>
      }
      history={
        reviewable.length > 0 && (
          <details className="dict-history">
            <summary>Mistakes this round ({reviewable.length})</summary>
            {reviewable.map(({ q: past, first, attempts }, i) => (
              <details key={reviewable.length - i}>
                <summary>
                  {past.key.name} · {past.timeSig} · First attempt{' '}
                  {mode === 'timed' && '(−' + 5 * attempts + ')'}
                </summary>
                {past === q && !locked && <p>Unfinished when the round ended.</p>}
                <Score
                  q={past}
                  notes={[
                    ...past.melody.filter((n) => n.bar === 0),
                    ...first,
                    ...past.melody.filter((n) => n.bar === 3),
                  ]}
                  bar={-1}
                  label="First attempt"
                />
                <p>Correct melody</p>
                <Score
                  q={past}
                  notes={past.melody.map((n) =>
                    n.bar === 1 || n.bar === 2 ? { ...n, mark: 'good' } : n,
                  )}
                  bar={playing?.q === past ? playing.bar : -1}
                  label="Correct melody"
                />
                <Button variant="secondary" onClick={() => play(past)}>
                  Play phrase
                </Button>
              </details>
            ))}
          </details>
        )
      }
    />
  );
}
