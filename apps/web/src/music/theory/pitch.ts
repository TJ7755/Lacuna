export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
export type Accidental = -2 | -1 | 0 | 1 | 2;
export type ClefId = 'treble' | 'bass' | 'alto' | 'tenor';

export interface SpelledPitch {
  readonly letter: Letter;
  readonly accidental: Accidental;
  readonly octave: number;
}

export const LETTERS: readonly Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const LETTER_SEMITONES: Readonly<Record<Letter, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

export interface ClefSpec {
  readonly id: ClefId;
  readonly label: string;
  readonly glyph: 'gClef' | 'fClef' | 'cClef';
  /** Staff step (0 = bottom line, 8 = top line) where the clef glyph anchors. */
  readonly anchorStep: number;
  /** Diatonic index (C4 = 28) of the bottom line of the stave (step 0). */
  readonly bottomLineDiatonic: number;
  /** Standard easier range (inclusive diatonic indices). */
  readonly easyRange: readonly [number, number];
  /** Harder range with ledger lines (inclusive diatonic indices). */
  readonly hardRange: readonly [number, number];
}

// Diatonic index: octave * 7 + letterIndex. C4 = 4 * 7 + 0 = 28.
export const CLEFS: Readonly<Record<ClefId, ClefSpec>> = {
  treble: {
    id: 'treble',
    label: 'Treble',
    glyph: 'gClef',
    anchorStep: 2, // G4 on second line
    bottomLineDiatonic: 30, // E4
    easyRange: [28, 40], // C4..A5
    hardRange: [25, 43], // G3..D6
  },
  bass: {
    id: 'bass',
    label: 'Bass',
    glyph: 'fClef',
    anchorStep: 6, // F3 on fourth line
    bottomLineDiatonic: 18, // G2
    easyRange: [16, 28], // E2..C4
    hardRange: [13, 31], // B1..F4
  },
  alto: {
    id: 'alto',
    label: 'Alto',
    glyph: 'cClef',
    anchorStep: 4, // C4 on middle line
    bottomLineDiatonic: 24, // F3
    easyRange: [22, 34], // D3..B4
    hardRange: [19, 37], // A2..E5
  },
  tenor: {
    id: 'tenor',
    label: 'Tenor',
    glyph: 'cClef',
    anchorStep: 6, // C4 on fourth line
    bottomLineDiatonic: 22, // D3
    easyRange: [20, 32], // B2..G4
    hardRange: [17, 35], // F2..C5
  },
};

export const CLEF_IDS: readonly ClefId[] = ['treble', 'bass', 'alto', 'tenor'];

function diatonicIndex(letter: Letter, octave: number): number {
  return octave * 7 + LETTERS.indexOf(letter);
}

export function fromDiatonicIndex(index: number, accidental: Accidental = 0): SpelledPitch {
  const octave = Math.floor(index / 7);
  const letterIndex = ((index % 7) + 7) % 7;
  return { letter: LETTERS[letterIndex]!, accidental, octave };
}

function pitchDiatonic(pitch: Pick<SpelledPitch, 'letter' | 'octave'>): number {
  return diatonicIndex(pitch.letter, pitch.octave);
}

// Choose the spelling after sampling so the stave never needs a double accidental.
export function spellEarRoot(
  midi: number,
  intervals: readonly (readonly [number, number])[],
): SpelledPitch {
  for (const accidental of [0, 1, -1] as const) {
    const natural = midi - accidental;
    const letter = LETTERS.find((l) => LETTER_SEMITONES[l] === natural % 12);
    if (!letter) continue;
    const root = { letter, octave: Math.floor(natural / 12) - 1, accidental };
    if (
      intervals.every(
        ([steps, semitones]) => Math.abs(transposeSpelled(root, steps, semitones).accidental) <= 1,
      )
    )
      return root;
  }
  throw new Error('No single-accidental spelling for this question');
}

export function midiOf(pitch: SpelledPitch): number {
  return (pitch.octave + 1) * 12 + LETTER_SEMITONES[pitch.letter] + pitch.accidental;
}

export function freqOfMidi(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Staff step relative to bottom line of the stave (0 = bottom line, 8 = top line). */
export function staffStep(pitch: Pick<SpelledPitch, 'letter' | 'octave'>, clef: ClefId): number {
  return pitchDiatonic(pitch) - CLEFS[clef].bottomLineDiatonic;
}

export function pitchFromStaffStep(
  step: number,
  clef: ClefId,
  accidental: Accidental = 0,
): SpelledPitch {
  return fromDiatonicIndex(CLEFS[clef].bottomLineDiatonic + step, accidental);
}

function accidentalSymbol(acc: Accidental): string {
  if (acc === 2) return '𝄪';
  if (acc === 1) return '♯';
  if (acc === -1) return '♭';
  if (acc === -2) return '𝄫';
  return '';
}

export function formatPitch(pitch: SpelledPitch, includeOctave = false): string {
  return `${pitch.letter}${accidentalSymbol(pitch.accidental)}${includeOctave ? pitch.octave : ''}`;
}

export function samePitchSpelling(a: SpelledPitch, b: SpelledPitch): boolean {
  return a.letter === b.letter && a.accidental === b.accidental && a.octave === b.octave;
}

/** Exact diatonic + chromatic transposition (preserves musical spelling). */
export function transposeSpelled(
  pitch: SpelledPitch,
  diatonicDelta: number,
  semitoneDelta: number,
): SpelledPitch {
  const targetDiatonic = pitchDiatonic(pitch) + diatonicDelta;
  const base = fromDiatonicIndex(targetDiatonic, 0);
  const targetMidi = midiOf(pitch) + semitoneDelta;
  const neededAcc = targetMidi - midiOf(base);
  const clamped = Math.max(-2, Math.min(2, neededAcc)) as Accidental;
  return { ...base, accidental: clamped };
}

export function pickRandom<T>(items: readonly T[], rng: () => number = Math.random): T {
  return items[Math.floor(rng() * items.length)]!;
}

export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}
