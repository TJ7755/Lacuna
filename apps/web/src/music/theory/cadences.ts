import { midiOf, pickRandom, transposeSpelled, type SpelledPitch } from './pitch';
import { keysForFilter, scaleDegreePitch, type KeyMode, type KeySignature } from './keys';

export type CadenceId = 'perfect' | 'imperfect' | 'plagal' | 'interrupted';

export interface CadenceSpec {
  readonly id: CadenceId;
  readonly label: string;
  readonly formulaMajor: string;
  readonly formulaMinor: string;
}

export const CADENCE_SPECS: readonly CadenceSpec[] = [
  { id: 'perfect', label: 'Perfect', formulaMajor: 'V → I', formulaMinor: 'V → i' },
  { id: 'imperfect', label: 'Imperfect', formulaMajor: 'I/ii/IV → V', formulaMinor: 'i/iv → V' },
  { id: 'plagal', label: 'Plagal', formulaMajor: 'IV → I', formulaMinor: 'iv → i' },
  { id: 'interrupted', label: 'Interrupted', formulaMajor: 'V → vi', formulaMinor: 'V → VI' },
];

export interface VoicedChord {
  readonly numeral: string;
  readonly treble: readonly SpelledPitch[];
  readonly bass: readonly SpelledPitch[];
  readonly allMidi: readonly number[];
}

export interface CadenceQuestion {
  readonly cadence: CadenceSpec;
  readonly key: KeySignature;
  readonly chords: readonly VoicedChord[];
}

interface DegreeChordDef {
  readonly degree: number;
  readonly numeral: string;
  readonly quality: 'maj' | 'min' | 'dim';
}

const MAJOR_DEGREES: Readonly<Record<number, DegreeChordDef>> = {
  1: { degree: 1, numeral: 'I', quality: 'maj' },
  2: { degree: 2, numeral: 'ii', quality: 'min' },
  4: { degree: 4, numeral: 'IV', quality: 'maj' },
  5: { degree: 5, numeral: 'V', quality: 'maj' },
  6: { degree: 6, numeral: 'vi', quality: 'min' },
};

const MINOR_DEGREES: Readonly<Record<number, DegreeChordDef>> = {
  1: { degree: 1, numeral: 'i', quality: 'min' },
  2: { degree: 2, numeral: 'ii°', quality: 'dim' },
  4: { degree: 4, numeral: 'iv', quality: 'min' },
  5: { degree: 5, numeral: 'V', quality: 'maj' },
  6: { degree: 6, numeral: 'VI', quality: 'maj' },
};

const PROGRESSIONS: Readonly<
  Record<CadenceId, readonly (readonly [number, number, number, number])[]>
> = {
  perfect: [
    [1, 4, 5, 1],
    [1, 2, 5, 1],
    [1, 6, 5, 1],
  ],
  imperfect: [
    [1, 6, 4, 5],
    [1, 4, 1, 5],
    [1, 2, 1, 5],
  ],
  plagal: [
    [1, 5, 4, 1],
    [1, 6, 4, 1],
    [1, 2, 4, 1],
  ],
  interrupted: [
    [1, 4, 5, 6],
    [1, 2, 5, 6],
  ],
};

function triadIntervals(quality: 'maj' | 'min' | 'dim'): readonly (readonly [number, number])[] {
  if (quality === 'maj')
    return [
      [0, 0],
      [2, 4],
      [4, 7],
    ];
  if (quality === 'min')
    return [
      [0, 0],
      [2, 3],
      [4, 7],
    ];
  return [
    [0, 0],
    [2, 3],
    [4, 6],
  ];
}

function voiceChord(
  key: KeySignature,
  def: DegreeChordDef,
  prevSopranoMidi: number | null,
): VoicedChord {
  const bassRoot = scaleDegreePitch(key, def.degree, 3, false);
  const bassNote: SpelledPitch =
    midiOf(bassRoot) > 55 ? { ...bassRoot, octave: bassRoot.octave - 1 } : bassRoot;

  const upperRoot = scaleDegreePitch(key, def.degree, 4, false);
  const rawTriad = triadIntervals(def.quality).map(([d, s]) => transposeSpelled(upperRoot, d, s));

  // Choose the closest close-position treble voicing to the previous soprano note for smooth voice leading.
  const candidates: SpelledPitch[][] = [
    rawTriad,
    [rawTriad[1]!, rawTriad[2]!, { ...rawTriad[0]!, octave: rawTriad[0]!.octave + 1 }],
    [
      rawTriad[2]!,
      { ...rawTriad[0]!, octave: rawTriad[0]!.octave + 1 },
      { ...rawTriad[1]!, octave: rawTriad[1]!.octave + 1 },
    ],
  ].map((voicing) => {
    const top = midiOf(voicing[2]!);
    if (top > 76) return voicing.map((p) => ({ ...p, octave: p.octave - 1 }));
    if (top < 62) return voicing.map((p) => ({ ...p, octave: p.octave + 1 }));
    return voicing;
  });

  const target = prevSopranoMidi ?? 69;
  let best = candidates[0]!;
  let bestDist = Infinity;
  for (const cand of candidates) {
    const dist = Math.abs(midiOf(cand[2]!) - target);
    if (dist < bestDist) {
      bestDist = dist;
      best = cand;
    }
  }

  return {
    numeral: def.numeral,
    treble: best,
    bass: [bassNote],
    allMidi: [midiOf(bassNote), ...best.map(midiOf)],
  };
}

export function generateCadenceQuestion(options: {
  cadenceId?: CadenceId;
  modeFilter?: 'both' | KeyMode;
  harder?: boolean;
  rng?: () => number;
}): CadenceQuestion {
  const rng = options.rng ?? Math.random;
  const cadence = options.cadenceId
    ? CADENCE_SPECS.find((c) => c.id === options.cadenceId)!
    : pickRandom(CADENCE_SPECS, rng);
  const maxFifths = options.harder ? 5 : 3;
  const key = pickRandom(
    keysForFilter({ modeFilter: options.modeFilter ?? 'both', maxFifths }),
    rng,
  );
  const table = key.mode === 'major' ? MAJOR_DEGREES : MINOR_DEGREES;
  const degrees = pickRandom(PROGRESSIONS[cadence.id], rng);

  const chords: VoicedChord[] = [];
  let prevSop: number | null = null;
  for (const deg of degrees) {
    const voiced = voiceChord(key, table[deg]!, prevSop);
    chords.push(voiced);
    prevSop = midiOf(voiced.treble[2]!);
  }

  return { cadence, key, chords };
}
