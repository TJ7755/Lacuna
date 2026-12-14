import { useEffect, useRef, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '../../components/ui/icons';
import { pianoSynth } from '../audio/pianoSynth';
import { freqOfMidi, LETTERS, LETTER_SEMITONES, type Letter } from '../theory/pitch';
import { useMusicShortcuts } from './useMusicShortcuts';

const bindings = 'AWSEDFTGYHUJK';
const pitches = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B', 'C'];
const BLACK_LABELS: Readonly<Record<number, readonly [string, string]>> = {
  1: ['C♯', 'D♭'],
  3: ['D♯', 'E♭'],
  6: ['F♯', 'G♭'],
  8: ['G♯', 'A♭'],
  10: ['A♯', 'B♭'],
};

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
        const sharp = (drillMode || note < 12) && pitches[pc + 1]?.includes('♯');
        const blackNote = note + 1;
        const blackPc = pc + 1;
        const blackPair = BLACK_LABELS[blackPc];
        const title = drillMode ? letter : letter + (octave + octOffset);
        const blackTitle = drillMode
          ? blackPair
            ? `${blackPair[0]} / ${blackPair[1]}`
            : pitches[blackPc]!
          : pitches[blackPc]! + (octave + octOffset);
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
            {pitches[note]}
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
