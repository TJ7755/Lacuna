import {
  CLEFS,
  fromDiatonicIndex,
  pickRandom,
  transposeSpelled,
  type Accidental,
  type ClefId,
  type SpelledPitch,
} from './pitch';

export interface IntervalSpec {
  readonly id: string;
  readonly shortName: string;
  readonly name: string;
  /** Diatonic steps above the lower note (0 = unison, 7 = octave). */
  readonly diatonic: number;
  /** Exact semitone span. */
  readonly semitones: number;
  readonly harderOnly: boolean;
}

export const INTERVAL_SPECS: readonly IntervalSpec[] = [
  {
    id: 'int:m2',
    shortName: 'min 2nd',
    name: 'Minor 2nd',
    diatonic: 1,
    semitones: 1,
    harderOnly: false,
  },
  {
    id: 'int:M2',
    shortName: 'maj 2nd',
    name: 'Major 2nd',
    diatonic: 1,
    semitones: 2,
    harderOnly: false,
  },
  {
    id: 'int:m3',
    shortName: 'min 3rd',
    name: 'Minor 3rd',
    diatonic: 2,
    semitones: 3,
    harderOnly: false,
  },
  {
    id: 'int:M3',
    shortName: 'maj 3rd',
    name: 'Major 3rd',
    diatonic: 2,
    semitones: 4,
    harderOnly: false,
  },
  {
    id: 'int:P4',
    shortName: 'perf 4th',
    name: 'Perfect 4th',
    diatonic: 3,
    semitones: 5,
    harderOnly: false,
  },
  {
    id: 'int:A4',
    shortName: 'aug 4th',
    name: 'Augmented 4th',
    diatonic: 3,
    semitones: 6,
    harderOnly: true,
  },
  {
    id: 'int:d5',
    shortName: 'dim 5th',
    name: 'Diminished 5th',
    diatonic: 4,
    semitones: 6,
    harderOnly: true,
  },
  {
    id: 'int:P5',
    shortName: 'perf 5th',
    name: 'Perfect 5th',
    diatonic: 4,
    semitones: 7,
    harderOnly: false,
  },
  {
    id: 'int:m6',
    shortName: 'min 6th',
    name: 'Minor 6th',
    diatonic: 5,
    semitones: 8,
    harderOnly: false,
  },
  {
    id: 'int:M6',
    shortName: 'maj 6th',
    name: 'Major 6th',
    diatonic: 5,
    semitones: 9,
    harderOnly: false,
  },
  {
    id: 'int:m7',
    shortName: 'min 7th',
    name: 'Minor 7th',
    diatonic: 6,
    semitones: 10,
    harderOnly: false,
  },
  {
    id: 'int:M7',
    shortName: 'maj 7th',
    name: 'Major 7th',
    diatonic: 6,
    semitones: 11,
    harderOnly: false,
  },
  {
    id: 'int:P8',
    shortName: 'perf 8ve',
    name: 'Perfect 8ve',
    diatonic: 7,
    semitones: 12,
    harderOnly: false,
  },
];

export interface IntervalQuestion {
  readonly spec: IntervalSpec;
  readonly clef: ClefId;
  readonly lower: SpelledPitch;
  readonly upper: SpelledPitch;
}

export function intervalsForDifficulty(harder: boolean): readonly IntervalSpec[] {
  return harder ? INTERVAL_SPECS : INTERVAL_SPECS.filter((s) => !s.harderOnly);
}

export function generateIntervalQuestion(options: {
  spec?: IntervalSpec;
  harder?: boolean;
  clef?: ClefId;
  rng?: () => number;
}): IntervalQuestion {
  const rng = options.rng ?? Math.random;
  const pool = intervalsForDifficulty(Boolean(options.harder));
  const spec = options.spec ?? pickRandom(pool, rng);
  const clef: ClefId = options.clef ?? (rng() < 0.72 ? 'treble' : 'bass');
  const [minD, maxD] = CLEFS[clef].easyRange;
  const maxLower = Math.max(minD, maxD - spec.diatonic);

  for (let attempt = 0; attempt < 40; attempt++) {
    const lowerIdx = minD + Math.floor(rng() * (maxLower - minD + 1));
    const accPool: readonly Accidental[] = options.harder ? [-1, 0, 0, 1] : [0, 0, -1, 1];
    const lower = fromDiatonicIndex(lowerIdx, pickRandom(accPool, rng));
    const upper = transposeSpelled(lower, spec.diatonic, spec.semitones);
    if (Math.abs(upper.accidental) <= 1) {
      return { spec, clef, lower, upper };
    }
  }

  // Guaranteed clean fallback (C4 or C3).
  const fallbackLower: SpelledPitch =
    clef === 'bass'
      ? { letter: 'C', accidental: 0, octave: 3 }
      : { letter: 'C', accidental: 0, octave: 4 };
  return {
    spec,
    clef,
    lower: fallbackLower,
    upper: transposeSpelled(fallbackLower, spec.diatonic, spec.semitones),
  };
}
