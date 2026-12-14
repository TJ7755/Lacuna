import {
  LETTERS,
  LETTER_SEMITONES,
  type Accidental,
  type ClefId,
  type Letter,
  type SpelledPitch,
} from './pitch';

export type KeyMode = 'major' | 'minor';

export interface KeySignature {
  readonly id: string;
  readonly name: string;
  readonly tonicLetter: Letter;
  readonly tonicAccidental: Accidental;
  readonly mode: KeyMode;
  /** Positive = sharps (1..7), negative = flats (-1..-7), 0 = none. */
  readonly fifths: number;
}

export const SHARP_ORDER: readonly Letter[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
export const FLAT_ORDER: readonly Letter[] = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

// Standard engraved staff steps (0 = bottom line, 8 = top line) for key signatures per clef.
export const KEY_SIG_SHARP_STEPS: Readonly<Record<ClefId, readonly number[]>> = {
  treble: [8, 5, 9, 6, 3, 7, 4],
  bass: [6, 3, 7, 4, 1, 5, 2],
  alto: [7, 4, 8, 5, 2, 6, 3],
  tenor: [2, 6, 3, 7, 4, 8, 5],
};

export const KEY_SIG_FLAT_STEPS: Readonly<Record<ClefId, readonly number[]>> = {
  treble: [4, 7, 3, 6, 2, 5, 1],
  bass: [2, 5, 1, 4, 0, 3, -1],
  alto: [3, 6, 2, 5, 1, 4, 0],
  tenor: [5, 8, 4, 7, 3, 6, 2],
};

export const ALL_KEYS: readonly KeySignature[] = [
  // Major keys (-7..+7)
  {
    id: 'key:Cb-major',
    name: 'C♭ major',
    tonicLetter: 'C',
    tonicAccidental: -1,
    mode: 'major',
    fifths: -7,
  },
  {
    id: 'key:Gb-major',
    name: 'G♭ major',
    tonicLetter: 'G',
    tonicAccidental: -1,
    mode: 'major',
    fifths: -6,
  },
  {
    id: 'key:Db-major',
    name: 'D♭ major',
    tonicLetter: 'D',
    tonicAccidental: -1,
    mode: 'major',
    fifths: -5,
  },
  {
    id: 'key:Ab-major',
    name: 'A♭ major',
    tonicLetter: 'A',
    tonicAccidental: -1,
    mode: 'major',
    fifths: -4,
  },
  {
    id: 'key:Eb-major',
    name: 'E♭ major',
    tonicLetter: 'E',
    tonicAccidental: -1,
    mode: 'major',
    fifths: -3,
  },
  {
    id: 'key:Bb-major',
    name: 'B♭ major',
    tonicLetter: 'B',
    tonicAccidental: -1,
    mode: 'major',
    fifths: -2,
  },
  {
    id: 'key:F-major',
    name: 'F major',
    tonicLetter: 'F',
    tonicAccidental: 0,
    mode: 'major',
    fifths: -1,
  },
  {
    id: 'key:C-major',
    name: 'C major',
    tonicLetter: 'C',
    tonicAccidental: 0,
    mode: 'major',
    fifths: 0,
  },
  {
    id: 'key:G-major',
    name: 'G major',
    tonicLetter: 'G',
    tonicAccidental: 0,
    mode: 'major',
    fifths: 1,
  },
  {
    id: 'key:D-major',
    name: 'D major',
    tonicLetter: 'D',
    tonicAccidental: 0,
    mode: 'major',
    fifths: 2,
  },
  {
    id: 'key:A-major',
    name: 'A major',
    tonicLetter: 'A',
    tonicAccidental: 0,
    mode: 'major',
    fifths: 3,
  },
  {
    id: 'key:E-major',
    name: 'E major',
    tonicLetter: 'E',
    tonicAccidental: 0,
    mode: 'major',
    fifths: 4,
  },
  {
    id: 'key:B-major',
    name: 'B major',
    tonicLetter: 'B',
    tonicAccidental: 0,
    mode: 'major',
    fifths: 5,
  },
  {
    id: 'key:Fs-major',
    name: 'F♯ major',
    tonicLetter: 'F',
    tonicAccidental: 1,
    mode: 'major',
    fifths: 6,
  },
  {
    id: 'key:Cs-major',
    name: 'C♯ major',
    tonicLetter: 'C',
    tonicAccidental: 1,
    mode: 'major',
    fifths: 7,
  },
  // Minor keys (-7..+7)
  {
    id: 'key:Ab-minor',
    name: 'A♭ minor',
    tonicLetter: 'A',
    tonicAccidental: -1,
    mode: 'minor',
    fifths: -7,
  },
  {
    id: 'key:Eb-minor',
    name: 'E♭ minor',
    tonicLetter: 'E',
    tonicAccidental: -1,
    mode: 'minor',
    fifths: -6,
  },
  {
    id: 'key:Bb-minor',
    name: 'B♭ minor',
    tonicLetter: 'B',
    tonicAccidental: -1,
    mode: 'minor',
    fifths: -5,
  },
  {
    id: 'key:F-minor',
    name: 'F minor',
    tonicLetter: 'F',
    tonicAccidental: 0,
    mode: 'minor',
    fifths: -4,
  },
  {
    id: 'key:C-minor',
    name: 'C minor',
    tonicLetter: 'C',
    tonicAccidental: 0,
    mode: 'minor',
    fifths: -3,
  },
  {
    id: 'key:G-minor',
    name: 'G minor',
    tonicLetter: 'G',
    tonicAccidental: 0,
    mode: 'minor',
    fifths: -2,
  },
  {
    id: 'key:D-minor',
    name: 'D minor',
    tonicLetter: 'D',
    tonicAccidental: 0,
    mode: 'minor',
    fifths: -1,
  },
  {
    id: 'key:A-minor',
    name: 'A minor',
    tonicLetter: 'A',
    tonicAccidental: 0,
    mode: 'minor',
    fifths: 0,
  },
  {
    id: 'key:E-minor',
    name: 'E minor',
    tonicLetter: 'E',
    tonicAccidental: 0,
    mode: 'minor',
    fifths: 1,
  },
  {
    id: 'key:B-minor',
    name: 'B minor',
    tonicLetter: 'B',
    tonicAccidental: 0,
    mode: 'minor',
    fifths: 2,
  },
  {
    id: 'key:Fs-minor',
    name: 'F♯ minor',
    tonicLetter: 'F',
    tonicAccidental: 1,
    mode: 'minor',
    fifths: 3,
  },
  {
    id: 'key:Cs-minor',
    name: 'C♯ minor',
    tonicLetter: 'C',
    tonicAccidental: 1,
    mode: 'minor',
    fifths: 4,
  },
  {
    id: 'key:Gs-minor',
    name: 'G♯ minor',
    tonicLetter: 'G',
    tonicAccidental: 1,
    mode: 'minor',
    fifths: 5,
  },
  {
    id: 'key:Ds-minor',
    name: 'D♯ minor',
    tonicLetter: 'D',
    tonicAccidental: 1,
    mode: 'minor',
    fifths: 6,
  },
  {
    id: 'key:As-minor',
    name: 'A♯ minor',
    tonicLetter: 'A',
    tonicAccidental: 1,
    mode: 'minor',
    fifths: 7,
  },
];

export function keysForFilter(options: {
  modeFilter: 'both' | 'major' | 'minor';
  includeSeven?: boolean;
  maxFifths?: number;
}): KeySignature[] {
  const limit = options.maxFifths ?? (options.includeSeven ? 7 : 6);
  return ALL_KEYS.filter(
    (k) =>
      Math.abs(k.fifths) <= limit &&
      (options.modeFilter === 'both' || k.mode === options.modeFilter),
  );
}

export function keyAccidentalForLetter(fifths: number, letter: Letter): Accidental {
  if (fifths > 0 && SHARP_ORDER.slice(0, fifths).includes(letter)) return 1;
  if (fifths < 0 && FLAT_ORDER.slice(0, -fifths).includes(letter)) return -1;
  return 0;
}

/** Return the 7 diatonic scale pitches starting at the given tonic octave. */
export function scalePitches(key: KeySignature, tonicOctave: number): SpelledPitch[] {
  const startIdx = LETTERS.indexOf(key.tonicLetter);
  const out: SpelledPitch[] = [];
  for (let degree = 0; degree < 7; degree++) {
    const letterIdx = (startIdx + degree) % 7;
    const octave = tonicOctave + Math.floor((startIdx + degree) / 7);
    const letter = LETTERS[letterIdx]!;
    out.push({
      letter,
      accidental: keyAccidentalForLetter(key.fifths, letter),
      octave,
    });
  }
  return out;
}

/** Return harmonic-minor raised leading note (degree 7 raised by 1 semitone) when in minor. */
export function scaleDegreePitch(
  key: KeySignature,
  degree1To7: number,
  tonicOctave: number,
  raisedLeading = false,
): SpelledPitch {
  const base = scalePitches(key, tonicOctave)[(degree1To7 - 1) % 7]!;
  if (raisedLeading && key.mode === 'minor' && degree1To7 === 7) {
    return { ...base, accidental: (base.accidental + 1) as Accidental };
  }
  return base;
}

export function keyTonicPitchClass(key: KeySignature): number {
  return (LETTER_SEMITONES[key.tonicLetter] + key.tonicAccidental + 12) % 12;
}

export function describeFifths(fifths: number): string {
  if (fifths === 0) return 'No sharps or flats';
  const count = Math.abs(fifths);
  const kind = fifths > 0 ? (count === 1 ? 'sharp' : 'sharps') : count === 1 ? 'flat' : 'flats';
  return `${count} ${kind}`;
}
