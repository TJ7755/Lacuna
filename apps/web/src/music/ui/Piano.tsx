import { useEffect, useRef, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '../../components/ui/icons';
import { pianoSynth } from '../audio/pianoSynth';
import { freqOfMidi, LETTERS, LETTER_SEMITONES, type Letter } from '../theory/pitch';
import { useMusicShortcuts } from './useMusicShortcuts';

const bindings = 'AWSEDFTGYHUJK';
const pitches = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B', 'C'];

interface KeysProps {
  active?: number;
  onPlay: (semitone: number, letter: Letter) => void;
  octave?: number;
  disabled?: boolean;
}

export function PianoKeys({ active, onPlay, octave, disabled }: KeysProps) {
  const letters: readonly Letter[] = octave === undefined ? LETTERS : [...LETTERS, 'C'];
  return (
    <div
      className="piano-keys"
      role="group"
      aria-label={octave === undefined ? 'Name the note' : 'Piano'}
    >
      {letters.map((letter, i) => {
        const note = i === 7 ? 12 : LETTER_SEMITONES[letter];
        const sharp = pitches[note + 1]?.includes('♯');
        const title = octave === undefined ? letter : letter + (i === 7 ? octave + 1 : octave);
        return (
          <div key={note} className="key-slot">
            <button
              type="button"
              data-press="none"
              className="ivory"
              title={title}
              aria-label={title}
              disabled={disabled}
              data-active={active === note}
              onClick={() => onPlay(note, letter)}
            >
              {octave === undefined ? letter : null}
            </button>
            {sharp &&
              (octave === undefined ? (
                <span className="ebony" aria-hidden="true" />
              ) : (
                <button
                  type="button"
                  data-press="none"
                  className="ebony"
                  title={pitches[note + 1]! + octave}
                  aria-label={pitches[note + 1]! + octave}
                  data-active={active === note + 1}
                  onClick={() => onPlay(note + 1, letter)}
                />
              ))}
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
