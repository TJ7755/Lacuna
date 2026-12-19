import {
  LETTERS,
  LETTER_SEMITONES,
  pickRandom,
  spellEarRoot,
  shuffle,
  staffStep,
  transposeSpelled,
  type Accidental,
  type ClefId,
  type Letter,
  type SpelledPitch,
} from './pitch';

export type IntervalNumber = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type IntervalQuality = 'M' | 'm' | 'P' | 'A' | 'd';

export interface IntervalSpec {
  readonly id: string;
  readonly number: IntervalNumber;
  readonly quality: IntervalQuality;
  readonly name: string;
  /** Diatonic steps above the lower note (1 = 2nd, 7 = octave). */
  readonly diatonic: number;
  /** Exact semitone span. */
  readonly semitones: number;
  readonly harderOnly: boolean;
}

export interface EarIntervalSpec {
  readonly id: string;
  readonly skillId: string;
  readonly name: string;
  readonly semitones: number;
  readonly harderOnly: boolean;
}

export const INTERVAL_NUM_LABELS: Readonly<Record<IntervalNumber, string>> = {
  2: '2nd',
  3: '3rd',
  4: '4th',
  5: '5th',
  6: '6th',
  7: '7th',
  8: 'Octave',
  9: '9th',
  10: '10th',
};

export const INTERVAL_QUALITIES: readonly {
  readonly id: IntervalQuality;
  readonly label: string;
}[] = [
  { id: 'M', label: 'Major' },
  { id: 'm', label: 'Minor' },
  { id: 'P', label: 'Perfect' },
  { id: 'A', label: 'Augmented' },
  { id: 'd', label: 'Diminished' },
];

const PERFECT_NUMBERS = new Set<IntervalNumber>([4, 5, 8]);

export function isValidIntervalQuality(num: IntervalNumber, quality: IntervalQuality): boolean {
  return PERFECT_NUMBERS.has(num)
    ? quality === 'P' || quality === 'A' || quality === 'd'
    : quality === 'M' || quality === 'm' || quality === 'A' || quality === 'd';
}

export function invalidQualityHint(num: IntervalNumber): string {
  return PERFECT_NUMBERS.has(num)
    ? '4ths, 5ths and octaves are perfect, augmented or diminished'
    : '2nds, 3rds, 6ths, 7ths, 9ths and 10ths are major, minor, augmented or diminished';
}

export function intervalNumbersForDifficulty(harder: boolean): readonly IntervalNumber[] {
  return harder ? [2, 3, 4, 5, 6, 7, 8, 9, 10] : [2, 3, 4, 5, 6, 7, 8];
}

export const INTERVAL_SPECS: readonly IntervalSpec[] = [
  // Standard (13)
  {
    id: 'int:m2',
    number: 2,
    quality: 'm',
    name: 'Minor 2nd',
    diatonic: 1,
    semitones: 1,
    harderOnly: false,
  },
  {
    id: 'int:M2',
    number: 2,
    quality: 'M',
    name: 'Major 2nd',
    diatonic: 1,
    semitones: 2,
    harderOnly: false,
  },
  {
    id: 'int:m3',
    number: 3,
    quality: 'm',
    name: 'Minor 3rd',
    diatonic: 2,
    semitones: 3,
    harderOnly: false,
  },
  {
    id: 'int:M3',
    number: 3,
    quality: 'M',
    name: 'Major 3rd',
    diatonic: 2,
    semitones: 4,
    harderOnly: false,
  },
  {
    id: 'int:P4',
    number: 4,
    quality: 'P',
    name: 'Perfect 4th',
    diatonic: 3,
    semitones: 5,
    harderOnly: false,
  },
  {
    id: 'int:A4',
    number: 4,
    quality: 'A',
    name: 'Augmented 4th',
    diatonic: 3,
    semitones: 6,
    harderOnly: false,
  },
  {
    id: 'int:d5',
    number: 5,
    quality: 'd',
    name: 'Diminished 5th',
    diatonic: 4,
    semitones: 6,
    harderOnly: false,
  },
  {
    id: 'int:P5',
    number: 5,
    quality: 'P',
    name: 'Perfect 5th',
    diatonic: 4,
    semitones: 7,
    harderOnly: false,
  },
  {
    id: 'int:m6',
    number: 6,
    quality: 'm',
    name: 'Minor 6th',
    diatonic: 5,
    semitones: 8,
    harderOnly: false,
  },
  {
    id: 'int:M6',
    number: 6,
    quality: 'M',
    name: 'Major 6th',
    diatonic: 5,
    semitones: 9,
    harderOnly: false,
  },
  {
    id: 'int:m7',
    number: 7,
    quality: 'm',
    name: 'Minor 7th',
    diatonic: 6,
    semitones: 10,
    harderOnly: false,
  },
  {
    id: 'int:M7',
    number: 7,
    quality: 'M',
    name: 'Major 7th',
    diatonic: 6,
    semitones: 11,
    harderOnly: false,
  },
  {
    id: 'int:P8',
    number: 8,
    quality: 'P',
    name: 'Perfect octave',
    diatonic: 7,
    semitones: 12,
    harderOnly: false,
  },
  // Harder extras (10)
  {
    id: 'int:A2',
    number: 2,
    quality: 'A',
    name: 'Augmented 2nd',
    diatonic: 1,
    semitones: 3,
    harderOnly: true,
  },
  {
    id: 'int:d3',
    number: 3,
    quality: 'd',
    name: 'Diminished 3rd',
    diatonic: 2,
    semitones: 2,
    harderOnly: true,
  },
  {
    id: 'int:d4',
    number: 4,
    quality: 'd',
    name: 'Diminished 4th',
    diatonic: 3,
    semitones: 4,
    harderOnly: true,
  },
  {
    id: 'int:A5',
    number: 5,
    quality: 'A',
    name: 'Augmented 5th',
    diatonic: 4,
    semitones: 8,
    harderOnly: true,
  },
  {
    id: 'int:A6',
    number: 6,
    quality: 'A',
    name: 'Augmented 6th',
    diatonic: 5,
    semitones: 10,
    harderOnly: true,
  },
  {
    id: 'int:d7',
    number: 7,
    quality: 'd',
    name: 'Diminished 7th',
    diatonic: 6,
    semitones: 9,
    harderOnly: true,
  },
  {
    id: 'int:m9',
    number: 9,
    quality: 'm',
    name: 'Minor 9th',
    diatonic: 8,
    semitones: 13,
    harderOnly: true,
  },
  {
    id: 'int:M9',
    number: 9,
    quality: 'M',
    name: 'Major 9th',
    diatonic: 8,
    semitones: 14,
    harderOnly: true,
  },
  {
    id: 'int:m10',
    number: 10,
    quality: 'm',
    name: 'Minor 10th',
    diatonic: 9,
    semitones: 15,
    harderOnly: true,
  },
  {
    id: 'int:M10',
    number: 10,
    quality: 'M',
    name: 'Major 10th',
    diatonic: 9,
    semitones: 16,
    harderOnly: true,
  },
];

export const EAR_INTERVAL_SPECS: readonly EarIntervalSpec[] = [
  { id: 'm2', skillId: 'int:m2', name: 'Minor 2nd', semitones: 1, harderOnly: false },
  { id: 'M2', skillId: 'int:M2', name: 'Major 2nd', semitones: 2, harderOnly: false },
  { id: 'm3', skillId: 'int:m3', name: 'Minor 3rd', semitones: 3, harderOnly: false },
  { id: 'M3', skillId: 'int:M3', name: 'Major 3rd', semitones: 4, harderOnly: false },
  { id: 'P4', skillId: 'int:P4', name: 'Perfect 4th', semitones: 5, harderOnly: false },
  { id: 'TT', skillId: 'int:A4', name: 'Tritone', semitones: 6, harderOnly: false },
  { id: 'P5', skillId: 'int:P5', name: 'Perfect 5th', semitones: 7, harderOnly: false },
  { id: 'm6', skillId: 'int:m6', name: 'Minor 6th', semitones: 8, harderOnly: false },
  { id: 'M6', skillId: 'int:M6', name: 'Major 6th', semitones: 9, harderOnly: false },
  { id: 'm7', skillId: 'int:m7', name: 'Minor 7th', semitones: 10, harderOnly: false },
  { id: 'M7', skillId: 'int:M7', name: 'Major 7th', semitones: 11, harderOnly: false },
  { id: 'P8', skillId: 'int:P8', name: 'Perfect octave', semitones: 12, harderOnly: false },
  { id: 'm9', skillId: 'int:m9', name: 'Minor 9th', semitones: 13, harderOnly: true },
  { id: 'M9', skillId: 'int:M9', name: 'Major 9th', semitones: 14, harderOnly: true },
  { id: 'm10', skillId: 'int:m10', name: 'Minor 10th', semitones: 15, harderOnly: true },
  { id: 'M10', skillId: 'int:M10', name: 'Major 10th', semitones: 16, harderOnly: true },
];

const KEYBOARD_NOTE_NAMES = new Set([
  'C',
  'C#',
  'Db',
  'D',
  'D#',
  'Eb',
  'E',
  'F',
  'F#',
  'Gb',
  'G',
  'G#',
  'Ab',
  'A',
  'A#',
  'Bb',
  'B',
]);
const KEYBOARD_NOTE_LIST = [...KEYBOARD_NOTE_NAMES];

function pitchAsciiName(pitch: Pick<SpelledPitch, 'letter' | 'accidental'>): string {
  const acc = pitch.accidental > 0 ? '#'.repeat(pitch.accidental) : 'b'.repeat(-pitch.accidental);
  return `${pitch.letter}${acc}`;
}

export function parseAsciiPitchClass(name: string): { letter: Letter; pitchClass: number } {
  const letter = name[0] as Letter;
  const alter = name.includes('#') ? 1 : name.includes('b') ? -1 : 0;
  return {
    letter,
    pitchClass: (((LETTER_SEMITONES[letter] + alter) % 12) + 12) % 12,
  };
}

function parseAsciiNote(name: string, octave: number): SpelledPitch {
  const letter = name[0] as Letter;
  const accidental: Accidental = name.includes('#') ? 1 : name.includes('b') ? -1 : 0;
  return { letter, accidental, octave };
}

export interface IntervalQuestion {
  readonly spec: IntervalSpec;
  readonly earSpec: EarIntervalSpec;
  readonly clef: ClefId;
  readonly lower: SpelledPitch;
  readonly upper: SpelledPitch;
  readonly melodic: boolean;
  readonly upperAscii: string;
}

export function intervalsForDifficulty(harder: boolean): readonly IntervalSpec[] {
  return harder ? INTERVAL_SPECS : INTERVAL_SPECS.filter((s) => !s.harderOnly);
}

export function earIntervalsForDifficulty(harder: boolean): readonly EarIntervalSpec[] {
  return harder ? EAR_INTERVAL_SPECS : EAR_INTERVAL_SPECS.filter((s) => !s.harderOnly);
}

function placeInterval(
  lowName: string,
  spec: IntervalSpec,
  clef: ClefId,
  rng: () => number,
): [SpelledPitch, SpelledPitch] | null {
  const hiMax = spec.number >= 9 ? 12 : 10;
  for (const oct of shuffle([2, 3, 4, 5], rng)) {
    const lower = parseAsciiNote(lowName, oct);
    const upper = transposeSpelled(lower, spec.diatonic, spec.semitones);
    if (Math.abs(upper.accidental) > 1) continue;
    const lowStep = staffStep(lower, clef);
    const hiStep = staffStep(upper, clef);
    if (lowStep >= -2 && hiStep <= hiMax) {
      return [lower, upper];
    }
  }
  return null;
}

export function generateIntervalQuestion(options: {
  spec?: IntervalSpec;
  harder?: boolean;
  clef?: ClefId;
  byEar?: boolean;
  requireKeyboardUpper?: boolean;
  rng?: () => number;
}): IntervalQuestion {
  const rng = options.rng ?? Math.random;
  const pool = intervalsForDifficulty(Boolean(options.harder));
  const earPool = earIntervalsForDifficulty(Boolean(options.harder));
  if (options.byEar) {
    // Sample sounds uniformly. Enharmonic spellings must not make a sound more likely.
    const earSpec =
      earPool.find((e) => e.semitones === options.spec?.semitones) ?? pickRandom(earPool, rng);
    // Keep the due skill for scheduling, but spell the notes as the audible answer.
    // For instance, a diminished third sounds like a major second.
    const spelling = pool.find((s) => s.id === earSpec.skillId)!;
    const spec = options.spec ?? spelling;
    const midi = 50 + Math.floor(rng() * 12);
    const lower = spellEarRoot(midi, [[spelling.diatonic, spelling.semitones]]);
    const upper = transposeSpelled(lower, spelling.diatonic, spelling.semitones);
    return {
      spec,
      earSpec,
      lower,
      upper,
      upperAscii: pitchAsciiName(upper),
      melodic: true,
      clef: midi < 57 ? 'bass' : 'treble',
    };
  }

  for (let attempt = 0; attempt < 400; attempt++) {
    const spec = options.spec ?? pickRandom(pool, rng);
    const lowName = pickRandom(KEYBOARD_NOTE_LIST, rng);
    const clef: ClefId = options.clef ?? (rng() < 0.5 ? 'treble' : 'bass');
    const placed = placeInterval(lowName, spec, clef, rng);
    if (!placed) continue;
    const [lower, upper] = placed;
    const upperAscii = pitchAsciiName(upper);
    if (options.requireKeyboardUpper && !KEYBOARD_NOTE_NAMES.has(upperAscii)) continue;
    const earSpec =
      earPool.find((e) => e.semitones === spec.semitones) ??
      EAR_INTERVAL_SPECS.find((e) => e.semitones === spec.semitones)!;
    return {
      spec,
      earSpec,
      clef,
      lower,
      upper,
      melodic: rng() < 0.5,
      upperAscii,
    };
  }

  // Deterministic fallback (C4 or C3).
  const spec = options.spec ?? pool[0]!;
  const clef: ClefId = options.clef ?? 'treble';
  const lower: SpelledPitch = {
    letter: LETTERS[0]!,
    accidental: 0,
    octave: clef === 'bass' ? 3 : 4,
  };
  const upper = transposeSpelled(lower, spec.diatonic, spec.semitones);
  const earSpec = EAR_INTERVAL_SPECS.find((e) => e.semitones === spec.semitones)!;
  return {
    spec,
    earSpec,
    clef,
    lower,
    upper,
    melodic: true,
    upperAscii: pitchAsciiName(upper),
  };
}
