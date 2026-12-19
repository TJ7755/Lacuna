import { useEffect, useRef, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '../../components/ui/icons';
import { pianoSynth } from '../audio/pianoSynth';
import { freqOfMidi, LETTERS, LETTER_SEMITONES, type Letter } from '../theory/pitch';
import { useMusicShortcuts } from './useMusicShortcuts';

const bindings = 'AWSEDFTGYHUJK';
export const pianoPitchNames = [
  'C',
  'C♯',
  'D',
  'D♯',
  'E',
  'F',
  'F♯',
  'G',
  'G♯',
  'A',
  'A♯',
  'B',
  'C',
];
const BLACK_LABELS: Readonly<Record<number, readonly [string, string]>> = {
  1: ['C♯', 'D♭'],
  3: ['D♯', 'E♭'],
  6: ['F♯', 'G♭'],
  8: ['G♯', 'A♭'],
  10: ['A♯', 'B♭'],
};

const SPLIT_COLUMNS: readonly (readonly string[])[] = [
  ['C'],
  ['C#', 'Db'],
  ['D'],
  ['D#', 'Eb'],
  ['E'],
  ['F'],
  ['F#', 'Gb'],
  ['G'],
  ['G#', 'Ab'],
  ['A'],
  ['A#', 'Bb'],
  ['Cb', 'B'],
];

const BLACK_SPLIT: Readonly<Record<number, readonly [string, string]>> = {
  1: ['C#', 'Db'],
  3: ['D#', 'Eb'],
  6: ['F#', 'Gb'],
  8: ['G#', 'Ab'],
  10: ['A#', 'Bb'],
};

function formatKeyName(name: string): string {
  return name.replace('#', '♯').replace(/(?<=[A-G])b/, '♭');
}

export function stepSplitPianoCursor(
  current: string,
  direction: 'left' | 'right' | 'up' | 'down',
  validNames?: ReadonlySet<string>,
): string {
  const isValid = (n: string) => !validNames || validNames.has(n);
  const colIdx = SPLIT_COLUMNS.findIndex((col) => col.includes(current));
  if (colIdx < 0) {
    for (const fallback of ['F', 'G', 'E', 'C']) {
      if (isValid(fallback)) return fallback;
    }
    return current;
  }

  if (direction === 'up' || direction === 'down') {
    const validInCol = SPLIT_COLUMNS[colIdx]!.filter(isValid);
    if (validInCol.length < 2) return current;
    return direction === 'up' ? validInCol[0]! : validInCol[validInCol.length - 1]!;
  }

  const delta = direction === 'right' ? 1 : -1;
  for (let i = colIdx + delta; i >= 0 && i < SPLIT_COLUMNS.length; i += delta) {
    const validInCol = SPLIT_COLUMNS[i]!.filter(isValid);
    if (validInCol.length === 1) return validInCol[0]!;
    if (validInCol.length > 1) {
      // On column 11 (['Cb', 'B']), default to 'B'; on black keys, default to sharp (upper).
      return i === 11 ? 'B' : validInCol[0]!;
    }
  }
  return current;
}

interface SplitKeysProps {
  validNames?: ReadonlySet<string>;
  selected?: string;
  active?: string;
  cursor?: string;
  wrong?: ReadonlySet<string>;
  disabled?: boolean;
  onSelect: (name: string) => void;
}

export function SplitPianoKeys({
  validNames,
  selected,
  active,
  cursor,
  wrong,
  disabled,
  onSelect,
}: SplitKeysProps) {
  const isEnabled = (name: string) => !disabled && (!validNames || validNames.has(name));

  function handlePointer(e: React.PointerEvent, name: string) {
    if (e.button !== 0 || !isEnabled(name)) return;
    e.preventDefault();
    onSelect(name);
  }

  function handleClick(e: React.MouseEvent, name: string) {
    if (e.detail !== 0 || !isEnabled(name)) return;
    onSelect(name);
  }

  return (
    <div className="piano-keys" role="group" aria-label="Choose key">
      {LETTERS.map((letter) => {
        const note = LETTER_SEMITONES[letter];
        const blackPair = BLACK_SPLIT[note + 1];
        const showCb = letter === 'B' && Boolean(validNames?.has('Cb'));

        return (
          <div key={letter} className="key-slot">
            {showCb && (
              <button
                type="button"
                data-press="none"
                className="ivory-upper"
                aria-label="C♭"
                disabled={!isEnabled('Cb')}
                data-active={active === 'Cb' || selected === 'Cb'}
                data-cursor={cursor === 'Cb'}
                data-wrong={Boolean(wrong?.has('Cb'))}
                onPointerDown={(e) => handlePointer(e, 'Cb')}
                onClick={(e) => handleClick(e, 'Cb')}
              >
                C♭
              </button>
            )}
            <button
              type="button"
              data-press="none"
              className="ivory"
              aria-label={letter}
              disabled={!isEnabled(letter)}
              data-active={active === letter || selected === letter}
              data-cursor={cursor === letter}
              data-wrong={Boolean(wrong?.has(letter))}
              onPointerDown={(e) => handlePointer(e, letter)}
              onClick={(e) => handleClick(e, letter)}
            >
              {letter}
            </button>
            {blackPair && (
              <div className="ebony-split">
                {blackPair.map((name) => (
                  <button
                    key={name}
                    type="button"
                    data-press="none"
                    className="ebony-half"
                    aria-label={formatKeyName(name)}
                    disabled={!isEnabled(name)}
                    data-active={active === name || selected === name}
                    data-cursor={cursor === name}
                    data-wrong={Boolean(wrong?.has(name))}
                    onPointerDown={(e) => handlePointer(e, name)}
                    onClick={(e) => handleClick(e, name)}
                  >
                    {formatKeyName(name)}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface KeysProps {
  active?: number;
  cursor?: number;
  wrong?: number;
  onPlay: (semitone: number, letter: Letter) => void;
  octave?: number;
  octaves?: number;
  disabled?: boolean;
}

export function PianoKeys({
  active,
  cursor,
  wrong,
  onPlay,
  octave,
  octaves = 1,
  disabled,
}: KeysProps) {
  const drillMode = octave === undefined;
  const slots = drillMode
    ? Array.from({ length: octaves }, (_, oct) =>
        LETTERS.map((letter) => ({
          letter,
          note: oct * 12 + LETTER_SEMITONES[letter],
          pc: LETTER_SEMITONES[letter],
          octOffset: oct,
        })),
      ).flat()
    : [...LETTERS, 'C' as const].map((letter, i) => ({
        letter,
        note: i === 7 ? 12 : LETTER_SEMITONES[letter],
        pc: LETTER_SEMITONES[letter],
        octOffset: i === 7 ? 1 : 0,
      }));

  function trigger(semitone: number, letter: Letter) {
    if (!disabled) onPlay(semitone, letter);
  }

  return (
    <div
      className="piano-keys"
      data-octaves={drillMode ? octaves : undefined}
      role="group"
      aria-label={drillMode ? 'Name the note' : 'Piano'}
    >
      {slots.map(({ letter, note, pc, octOffset }) => {
        const sharp = (drillMode || note < 12) && pianoPitchNames[pc + 1]?.includes('♯');
        const blackNote = note + 1;
        const blackPc = pc + 1;
        const blackPair = BLACK_LABELS[blackPc];
        const title = drillMode ? letter : letter + (octave + octOffset);
        const blackTitle = drillMode
          ? blackPair
            ? `${blackPair[0]} / ${blackPair[1]}`
            : pianoPitchNames[blackPc]!
          : pianoPitchNames[blackPc]! + (octave + octOffset);
        const whiteActive =
          active !== undefined && (drillMode && octaves > 1 ? pc === active : active === note);
        const blackActive =
          active !== undefined &&
          (drillMode && octaves > 1 ? blackPc === active : active === blackNote);

        return (
          <div key={note} className="key-slot">
            <button
              type="button"
              data-press="none"
              className="ivory"
              title={title}
              aria-label={title}
              disabled={disabled}
              data-active={whiteActive}
              data-cursor={cursor === note}
              data-wrong={wrong === note}
              onPointerDown={(e) => {
                if (!drillMode || e.button !== 0 || disabled) return;
                e.preventDefault();
                trigger(note, letter);
              }}
              onClick={(e) => {
                if (drillMode && e.detail !== 0) return;
                trigger(note, letter);
              }}
            >
              {drillMode ? letter : null}
            </button>
            {sharp && (
              <button
                type="button"
                data-press="none"
                className="ebony"
                title={blackTitle}
                aria-label={blackTitle}
                disabled={disabled}
                data-active={blackActive}
                data-cursor={cursor === blackNote}
                data-wrong={wrong === blackNote}
                onPointerDown={(e) => {
                  if (!drillMode || e.button !== 0 || disabled) return;
                  e.preventDefault();
                  trigger(blackNote, letter);
                }}
                onClick={(e) => {
                  if (drillMode && e.detail !== 0) return;
                  trigger(blackNote, letter);
                }}
              >
                {drillMode && blackPair ? (
                  <>
                    <span>{blackPair[0]}</span>
                    <span>{blackPair[1]}</span>
                  </>
                ) : null}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Piano({ enabled }: { enabled: boolean }) {
  const [octave, setOctave] = useState(4);
  const [note, setNote] = useState(0);
  const [playing, setPlaying] = useState(false);
  const release = useRef<number | undefined>(undefined);
  const base = (octave + 1) * 12;
  const frequency = freqOfMidi(base + note);

  useEffect(() => () => window.clearTimeout(release.current), []);

  function play(index: number) {
    pianoSynth.playNote(base + index, 0.95);
    setPlaying(true);
    setNote(index);
    window.clearTimeout(release.current);
    release.current = window.setTimeout(() => setPlaying(false), 420);
  }

  useMusicShortcuts(
    (event) => {
      const key = bindings.indexOf(event.key.toUpperCase());
      if (key < 0) return;
      event.preventDefault();
      play(key);
    },
    { enabled },
  );

  const wave = Array.from({ length: 151 }, (_, i) => {
    const phase = i * Math.PI * 0.04 * 2 ** (note / 12);
    return `${i},${(16 - Math.sin(phase) * 9 - Math.sin(phase * 2) * 3).toFixed(1)}`;
  }).join(' ');

  return (
    <section className="piano" aria-label="Warm-up piano">
      <div className="piano-panel">
        <div className="speaker" />
        <div className="pitch-display" data-playing={playing}>
          <strong>
            {pianoPitchNames[note]}
            {note === 12 ? octave + 1 : octave}
          </strong>
          <svg viewBox="0 0 150 32" aria-hidden="true" preserveAspectRatio="none">
            <polyline fill="none" stroke="currentColor" strokeWidth="1.5" points={wave} />
          </svg>
          <span>{frequency.toFixed(1)} Hz</span>
        </div>
        <div className="octaves">
          <button
            type="button"
            aria-label="Octave down"
            disabled={octave <= 2}
            onClick={() => setOctave(octave - 1)}
          >
            <ChevronLeftIcon />
          </button>
          <button
            type="button"
            aria-label="Octave up"
            disabled={octave >= 6}
            onClick={() => setOctave(octave + 1)}
          >
            <ChevronRightIcon />
          </button>
        </div>
      </div>
      <PianoKeys octave={octave} active={playing ? note : undefined} onPlay={play} />
    </section>
  );
}
