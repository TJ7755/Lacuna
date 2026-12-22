// PROTOTYPE, throwaway. Writing notes on a stave, for dictation and transposition: the same stave, the same keys.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Button } from '../components/ui/Button';
import { pianoSynth } from '../music/audio/pianoSynth';
import { BRAVURA_GLYPHS } from '../music/notation/bravura';
import { TranspositionStave } from '../music/notation/TranspositionStave';
import {
  initialEntries,
  markAnswer,
  playback,
  readEntries,
  type Entry,
} from '../music/theory/dictation';
import { LETTERS, midiOf, type Letter } from '../music/theory/pitch';
import {
  evaluateTranspositionAnswer,
  formatFifthsLabel,
  nearestStaffStepForLetter,
  printPartNotes,
  readTranspositionAnswer,
  type TranspositionAccidental,
} from '../music/theory/transposition';
import type { Question } from './music-questions';

const LENGTHS = [
    [0.5, 'Quaver'],
    [1, 'Crotchet'],
    [2, 'Minim'],
  ] as const,
  SIGNS = [
    ['#', '♯', 'Sharp'],
    ['b', '♭', 'Flat'],
    ['n', '♮', 'Natural'],
  ] as const;
const Length = ({ beats }: { beats: number }) => (
  <svg width="24" height="28" viewBox="0 0 26 30" fill="currentColor" aria-hidden="true">
    <path
      transform="translate(4 24) scale(.03 -.03)"
      d={BRAVURA_GLYPHS[beats === 2 ? 'half' : 'black']!.d}
    />
    <path d="M12.5 24V2" stroke="currentColor" strokeWidth="1.3" />
    {beats === 0.5 && (
      <path d={BRAVURA_GLYPHS.flagUp!.d} transform="translate(12.5 2) scale(.03 -.03)" />
    )}
  </svg>
);

/** Our typefaces have no sharps or flats, and a borrowed one brings too much space with it. */
export const signs = (text: string): ReactNode =>
  text.split(/([♯♭♮])/).map((x, i) =>
    i % 2 ? (
      <span key={i} className="acc">
        {x}
      </span>
    ) : (
      x
    ),
  );

export function WriteNotes({
  q,
  onPlay,
  onSettle,
  onNext,
  rail,
}: {
  q: Question;
  rail: RefObject<HTMLSpanElement | null>;
  onPlay: () => void;
  onSettle: (right: boolean, from?: Element | null) => void;
  onNext: () => void;
}) {
  const d = q.dictation,
    t = q.transpose,
    pitch = !d || d.focus !== 'rhythm',
    rhythm = !!d && d.focus !== 'notes',
    clef = t ? t.target.clef : 'treble';
  const [notes, setNotes] = useState<Entry[]>(() =>
      d ? initialEntries(d) : t!.rhythm.map((dur) => ({ dur, step: null, acc: '' })),
    ),
    [at, setAt] = useState(0),
    [fifths, setFifths] = useState(0);
  const [marked, setMarked] = useState<{
      right: boolean;
      say: string;
      marks: boolean[];
      shown?: boolean;
    }>(),
    typed = useRef(false),
    stave = useRef<HTMLDivElement>(null);
  const used = notes.reduce((s, n) => s + n.dur, 0),
    left = !d ? 0 : used === 2 * d.bpb ? 0 : d.bpb - (used % d.bpb),
    full = !left && (!pitch || notes.every((n) => n.step !== null)),
    last = notes.at(-1),
    dotted = last?.dur === 1.5 || last?.dur === 3,
    canDot =
      !!d && !!last && (dotted || (last.dur !== 0.5 && used % d.bpb !== 0 && left >= last.dur / 2)),
    over = !!marked?.right || !!marked?.shown;
  const edit = (next: Entry[]) => {
    if (over) return;
    setMarked(undefined);
    setNotes(next);
  };
  const hear = (list: Entry[], i: number) => {
    const midi = d
      ? readEntries(d, list)[i]?.midi
      : (() => {
          const p = readTranspositionAnswer(fifths, list, clef, t!.timeSig, t!.rhythm)[i];
          return p ? midiOf(p) : null;
        })();
    if (midi) {
      pianoSynth.stopAll();
      pianoSynth.playNote(midi, 0.5);
    }
  };
  const put = (i: number, change: Partial<Entry>, sound = true) => {
    if (over || !notes[i]) return;
    const next = notes.map((n, j) => (j === i ? { ...n, ...change } : n));
    edit(next);
    if (sound && pitch) hear(next, i);
  };
  const move = (by: number) => {
    if (pitch && notes[at])
      put(at, { step: Math.max(-6, Math.min(14, (notes[at]!.step ?? 4) + by)) });
  };
  const sign = (acc: TranspositionAccidental) => {
    if (pitch && notes[at]?.step !== undefined) put(at, { acc: notes[at]!.acc === acc ? '' : acc });
  };
  const add = (dur: number) => {
    if (!rhythm || dur > left || over) return;
    const next = [
      ...notes,
      {
        dur,
        step: pitch ? (last?.step ?? d!.melody.filter((n) => n.bar === 0).at(-1)!.step) : null,
        acc: '' as const,
      },
    ];
    edit(next);
    typed.current = false;
    setAt(notes.length);
    hear(next, notes.length);
  };
  const undo = () => {
    if (rhythm && last) {
      edit(notes.slice(0, -1));
      setAt(Math.max(0, Math.min(at, notes.length - 2)));
    }
  };
  const dot = () => {
    if (rhythm && canDot)
      edit(
        notes.map((n, i) =>
          i === notes.length - 1 ? { ...n, dur: dotted ? n.dur / 1.5 : n.dur * 1.5 } : n,
        ),
      );
  };
  const pick = (i: number) => {
    typed.current = false;
    setAt(Math.max(0, Math.min(notes.length - 1, i)));
  };
  const check = () => {
    if (!full || over) return;
    if (d) {
      const r = markAnswer(d, readEntries(d, notes));
      setMarked({
        right: r.correct,
        marks: r.marked.map((n) => n.mark === 'good'),
        say: r.correct
          ? `${d.key.name}, ${d.timeSig}`
          : `${r.wrong === 1 ? 'One note isn’t' : `${r.wrong} notes aren’t`} right${r.octaves ? `, ${r.octaves === r.wrong ? '' : `${r.octaves} `}in the wrong octave` : ''}`,
      });
      onSettle(r.correct, stave.current);
    } else {
      const r = evaluateTranspositionAnswer(t!, fifths, notes);
      setMarked({ right: r.ok, marks: [...r.marks], say: r.ok ? r.detail : r.summary });
      onSettle(r.ok, stave.current);
    }
  };
  const reveal = () => {
    onSettle(false);
    pianoSynth.stopAll();
    if (d) setNotes(d.middle.map(({ dur, step, acc }) => ({ dur, step, acc })));
    else {
      setFifths(t!.target.fifths);
      setNotes(
        printPartNotes(t!.target, t!.timeSig, t!.rhythm).map((n, i) => ({
          dur: t!.rhythm[i]!,
          ...n,
        })),
      );
    }
    setMarked({
      right: false,
      shown: true,
      marks: [],
      say: t
        ? evaluateTranspositionAnswer(
            t,
            t.target.fifths,
            printPartNotes(t.target, t.timeSig, t.rhythm),
          ).detail
        : `${d!.key.name}, ${d!.timeSig}`,
    });
  };
  const mine = () => {
    if (d) {
      pianoSynth.stopAll();
      pianoSynth.playSequence(
        playback(
          d,
          [
            ...d.melody.filter((n) => n.bar === 0),
            ...readEntries(d, notes),
            ...d.melody.filter((n) => n.bar === 3),
          ],
          false,
        ),
      );
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      document.activeElement?.getAttribute('role') === 'radio'
    )
      return;
    const focus = document.activeElement;
    if (e.key === 'Enter' && focus instanceof HTMLButtonElement && focus.matches(':focus-visible'))
      return;
    const act: Record<string, () => void> = {
      Enter: () => (over ? onNext() : check()),
      ArrowLeft: () => pick(at - 1),
      ArrowRight: () => pick(at + 1),
      ArrowUp: () => move(1),
      ArrowDown: () => move(-1),
      '#': () => sign('#'),
      '+': () => sign('#'),
      '-': () => sign('b'),
      n: () => sign('n'),
      '=': () => sign('n'),
      '0': () => put(at, { acc: '' }, false),
      Backspace: undo,
      '.': dot,
      '1': () => add(0.5),
      '2': () => add(1),
      '3': () => add(2),
      '[': () => t && !over && setFifths((f) => Math.max(-7, f - 1)),
      ']': () => t && !over && setFifths((f) => Math.min(7, f + 1)),
    };
    if (act[e.key]) {
      e.preventDefault();
      act[e.key]!();
      return;
    }
    const up = e.key.toUpperCase() as Letter;
    if (pitch && !over && notes.length && LETTERS.includes(up)) {
      const i = typed.current ? Math.min(at + 1, notes.length - 1) : at,
        before = notes
          .slice(0, i)
          .reverse()
          .find((n) => n.step !== null)?.step;
      put(i, {
        step: nearestStaffStepForLetter(
          up,
          clef,
          (typed.current ? before : null) ?? notes[i]!.step ?? before ?? 4,
        ),
        acc: '',
      });
      setAt(i);
      typed.current = true;
    }
  };
  const latest = useRef(onKey);
  latest.current = onKey;
  useEffect(() => {
    const f = (e: KeyboardEvent) => latest.current(e);
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);

  const shown = d
    ? readEntries(d, notes).map((n, i) => ({
        ...n,
        mark:
          marked && !marked.shown
            ? marked.marks[i]
              ? ('good' as const)
              : ('bad' as const)
            : undefined,
      }))
    : [];
  const phrase = d && [
      ...d.melody.filter((n) => n.bar === 0),
      ...shown,
      ...d.melody.filter((n) => n.bar === 3),
    ],
    ahead = d ? d.melody.filter((n) => n.bar === 0).length : 0;
  const onPlace =
    pitch && !over
      ? (i: number, step: number) => {
          const j = i - ahead;
          if (j >= 0 && j < notes.length) {
            pick(j);
            put(j, { step });
          }
        }
      : undefined;
  return (
    <>
      <div className="words asked writing">
        <h2>{signs(q.ask)}</h2>
        <div className="score two-staves" ref={stave}>
          {d ? (
            <>
              <TranspositionStave
                clef="treble"
                fifths={d.key.fifths}
                alignedSigCount={Math.abs(d.key.fifths)}
                timeSig={d.timeSig}
                notes={phrase!}
                rhythm={phrase!.map((n) => n.dur)}
                bars={{
                  count: 4,
                  positions: phrase!.map((n) => n.bar * d.bpb + n.start),
                  highlight: -1,
                }}
                interactive={!!onPlace && notes.length > 0}
                selectedIndex={notes.length && !over ? ahead + at : null}
                onPlaceNote={onPlace}
                ariaLabel="Write the two middle bars of the phrase"
              />
              {!pitch && (
                <TranspositionStave
                  pitchBank
                  clef="treble"
                  fifths={d.key.fifths}
                  alignedSigCount={Math.abs(d.key.fifths)}
                  timeSig={d.timeSig}
                  rhythm={d.pool.map(() => 1)}
                  notes={d.pool.map(
                    (n) =>
                      printPartNotes(
                        { clef: 'treble', fifths: d.key.fifths, notes: [n] },
                        d.timeSig,
                        [1],
                      )[0]!,
                  )}
                  ariaLabel="The pitches, in order"
                />
              )}
            </>
          ) : (
            <>
              <figure>
                <figcaption>{t!.given.label === 'Concert pitch' ? 'Sounds' : 'Written'}</figcaption>
                <TranspositionStave
                  clef={t!.given.clef}
                  fifths={t!.given.fifths}
                  alignedSigCount={7}
                  timeSig={t!.timeSig}
                  rhythm={t!.rhythm}
                  notes={printPartNotes(t!.given, t!.timeSig, t!.rhythm)}
                  ariaLabel="The part you’re given"
                />
              </figure>
              <figure>
                <figcaption>
                  {t!.target.label === 'Concert pitch' ? 'Sounds' : 'Written'}
                </figcaption>
                <TranspositionStave
                  clef={clef}
                  fifths={fifths}
                  alignedSigCount={7}
                  timeSig={t!.timeSig}
                  rhythm={t!.rhythm}
                  notes={notes.map((n, i) => ({
                    step: n.step,
                    acc: n.acc,
                    mark: marked && !marked.shown ? (marked.marks[i] ? 'good' : 'bad') : null,
                  }))}
                  sigWrong={
                    !!marked && !marked.right && !marked.shown && fifths !== t!.target.fifths
                  }
                  interactive={!over}
                  selectedIndex={over ? null : at}
                  onPlaceNote={onPlace}
                  ariaLabel="Your part"
                />
              </figure>
            </>
          )}
        </div>
        <div className="because" role="status">
          <span>{marked && signs(marked.say)}</span>
          {!over ? (
            <Button variant="ghost" onClick={reveal}>
              Show answer
            </Button>
          ) : (
            marked?.shown && (
              <Button variant="secondary" onClick={onNext}>
                Next
              </Button>
            )
          )}
        </div>
      </div>
      <div className="last tools" data-answers>
        <div className="kit">
          {rhythm && (
            <span className="kit-set">
              {LENGTHS.map(([beats, name]) => (
                <Button
                  key={beats}
                  variant="secondary"
                  aria-label={name}
                  disabled={over || beats > left}
                  onClick={() => add(beats)}
                >
                  <Length beats={beats} />
                </Button>
              ))}
              <Button
                variant="secondary"
                aria-pressed={dotted}
                disabled={over || !canDot}
                onClick={dot}
              >
                Dot
              </Button>
              <Button variant="secondary" disabled={over || !last} onClick={undo}>
                Undo
              </Button>
            </span>
          )}
          {pitch && (
            <span className="kit-set">
              {SIGNS.map(([acc, text, name]) => (
                <Button
                  key={acc}
                  variant="secondary"
                  aria-label={name}
                  aria-pressed={notes[at]?.acc === acc}
                  disabled={over || notes[at]?.step === undefined}
                  onClick={() => sign(acc)}
                >
                  {text}
                </Button>
              ))}
              <Button
                variant="secondary"
                aria-label="Move down"
                disabled={over || !notes[at]}
                onClick={() => move(-1)}
              >
                ↓
              </Button>
              <Button
                variant="secondary"
                aria-label="Move up"
                disabled={over || !notes[at]}
                onClick={() => move(1)}
              >
                ↑
              </Button>
            </span>
          )}
          {t && (
            <span className="kit-set">
              <Button
                variant="secondary"
                aria-label="One more flat"
                disabled={over || fifths === -7}
                onClick={() => setFifths(fifths - 1)}
              >
                −
              </Button>
              <output aria-label="Key signature">
                {fifths ? formatFifthsLabel(fifths) : 'No key'}
              </output>
              <Button
                variant="secondary"
                aria-label="One more sharp"
                disabled={over || fifths === 7}
                onClick={() => setFifths(fifths + 1)}
              >
                +
              </Button>
            </span>
          )}
        </div>
        <div className="two">
          <button data-press="none" className="listen" onClick={onPlay}>
            <span ref={rail} className="along" />
            <b>Listen</b>
          </button>
          {d && (
            <Button variant="ghost" size="lg" disabled={!full} onClick={mine}>
              Hear mine
            </Button>
          )}
          <Button variant="primary" size="lg" disabled={!full || over} onClick={check}>
            Check
          </Button>
        </div>
      </div>
    </>
  );
}
