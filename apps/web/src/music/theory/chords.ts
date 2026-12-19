import {
  formatPitch,
  midiOf,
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
import { keysForFilter, type KeyMode, type KeySignature } from './keys';

export type ChordQualityId =
  'maj' | 'min' | 'dim' | 'aug' | 'dom7' | 'maj7' | 'min7' | 'hdim7' | 'dim7';

export type ChordInversion = 0 | 1 | 2 | 3;

export interface ChordQualitySpec {
  readonly id: ChordQualityId;
  readonly skillId: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly isSeventh: boolean;
  /** Pairs of [diatonicDelta, semitoneDelta] above the root. */
  readonly intervals: readonly (readonly [number, number])[];
}

export const CHORD_QUALITIES: readonly ChordQualitySpec[] = [
  {
    id: 'maj',
    skillId: 'chord:maj',
    label: 'Major',
    shortLabel: 'major',
    isSeventh: false,
    intervals: [
      [0, 0],
      [2, 4],
      [4, 7],
    ],
  },
  {
    id: 'min',
    skillId: 'chord:min',
    label: 'Minor',
    shortLabel: 'minor',
    isSeventh: false,
    intervals: [
      [0, 0],
      [2, 3],
      [4, 7],
    ],
  },
  {
    id: 'dim',
    skillId: 'chord:dim',
    label: 'Diminished',
    shortLabel: 'diminished',
    isSeventh: false,
    intervals: [
      [0, 0],
      [2, 3],
      [4, 6],
    ],
  },
  {
    id: 'aug',
    skillId: 'chord:aug',
    label: 'Augmented',
    shortLabel: 'augmented',
    isSeventh: false,
    intervals: [
      [0, 0],
      [2, 4],
      [4, 8],
    ],
  },
  {
    id: 'dom7',
    skillId: 'chord:dom7',
    label: 'Dominant 7th',
    shortLabel: 'dominant 7th',
    isSeventh: true,
    intervals: [
      [0, 0],
      [2, 4],
      [4, 7],
      [6, 10],
    ],
  },
  {
    id: 'maj7',
    skillId: 'chord:maj7',
    label: 'Major 7th',
    shortLabel: 'major 7th',
    isSeventh: true,
    intervals: [
      [0, 0],
      [2, 4],
      [4, 7],
      [6, 11],
    ],
  },
  {
    id: 'min7',
    skillId: 'chord:min7',
    label: 'Minor 7th',
    shortLabel: 'minor 7th',
    isSeventh: true,
    intervals: [
      [0, 0],
      [2, 3],
      [4, 7],
      [6, 10],
    ],
  },
  {
    id: 'hdim7',
    skillId: 'chord:hdim7',
    label: 'Half-diminished 7th',
    shortLabel: 'half-diminished 7th',
    isSeventh: true,
    intervals: [
      [0, 0],
      [2, 3],
      [4, 6],
      [6, 10],
    ],
  },
  {
    id: 'dim7',
    skillId: 'chord:dim7',
    label: 'Diminished 7th',
    shortLabel: 'diminished 7th',
    isSeventh: true,
    intervals: [
      [0, 0],
      [2, 3],
      [4, 6],
      [6, 9],
    ],
  },
];

export const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;
export const INVERSION_NAMES = [
  'Root position',
  '1st inversion',
  '2nd inversion',
  '3rd inversion',
] as const;
export const INVERSION_NUMERAL_LABELS = [
  'a (root)',
  'b (1st inv.)',
  'c (2nd inv.)',
  'd (3rd inv.)',
] as const;
const INVERSION_LETTERS = ['a', 'b', 'c', 'd'] as const;

export type ChordScope = 'triads' | 'sevenths' | 'both';
export type ChordQuestionKind = 'quality' | 'roman' | 'ear';

export interface ChordQuestion {
  readonly kind: ChordQuestionKind;
  readonly quality: ChordQualitySpec;
  readonly root: SpelledPitch;
  readonly rootAscii: string;
  readonly inversion: ChordInversion;
  readonly pitches: readonly SpelledPitch[];
  readonly midis: readonly number[];
  readonly clef: ClefId;
  readonly key?: KeySignature;
  /** 0-based scale degree (0 = I .. 6 = VII) in Roman numeral mode. */
  readonly degree?: number;
}

const ALL_ROOTS: readonly string[] = [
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
];

const HARMONIC_SCALE: Readonly<Record<KeyMode, readonly number[]>> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 11],
};

function parseRoot(name: string, octave: number): SpelledPitch {
  const letter = name[0] as Letter;
  const accidental: Accidental = name.includes('#') ? 1 : name.includes('b') ? -1 : 0;
  return { letter, accidental, octave };
}

function asciiOf(pitch: Pick<SpelledPitch, 'letter' | 'accidental'>): string {
  const acc = pitch.accidental > 0 ? '#'.repeat(pitch.accidental) : 'b'.repeat(-pitch.accidental);
  return `${pitch.letter}${acc}`;
}

function buildInvertedChord(
  root: SpelledPitch,
  quality: ChordQualitySpec,
  inversion: ChordInversion,
): SpelledPitch[] {
  let notes = quality.intervals.map(([d, s]) => transposeSpelled(root, d, s));
  for (let k = 0; k < inversion; k++) {
    notes = [...notes.slice(1), transposeSpelled(notes[0]!, 7, 12)];
  }
  return notes;
}

function placeChordOnStave(
  rootName: string,
  quality: ChordQualitySpec,
  inversion: ChordInversion,
  clef: ClefId,
  rng: () => number,
): { root: SpelledPitch; pitches: SpelledPitch[] } | null {
  for (const oct of shuffle([2, 3, 4, 5], rng)) {
    const root = parseRoot(rootName, oct);
    const pitches = buildInvertedChord(root, quality, inversion);
    if (pitches.some((p) => Math.abs(p.accidental) > 1)) continue;
    const steps = pitches.map((p) => staffStep(p, clef));
    if (Math.min(...steps) >= -2 && Math.max(...steps) <= 11) {
      return { root, pitches };
    }
  }
  return null;
}

function diatonicChordQuality(
  mode: KeyMode,
  degree0: number,
  isSeventh: boolean,
): ChordQualityId | null {
  const scale = HARMONIC_SCALE[mode];
  const third = (scale[(degree0 + 2) % 7]! - scale[degree0]! + 12) % 12;
  const fifth = (scale[(degree0 + 4) % 7]! - scale[degree0]! + 12) % 12;
  const seventh = (scale[(degree0 + 6) % 7]! - scale[degree0]! + 12) % 12;
  const tri: ChordQualityId | null =
    third === 4 && fifth === 7
      ? 'maj'
      : third === 3 && fifth === 7
        ? 'min'
        : third === 3 && fifth === 6
          ? 'dim'
          : third === 4 && fifth === 8
            ? 'aug'
            : null;
  if (!tri) return null;
  if (!isSeventh) return tri;
  const map: Record<string, ChordQualityId> = {
    'maj,11': 'maj7',
    'maj,10': 'dom7',
    'min,10': 'min7',
    'dim,10': 'hdim7',
    'dim,9': 'dim7',
  };
  return map[`${tri},${seventh}`] ?? null;
}

export function formatRomanNumeral(
  degree0: number,
  qualityId: ChordQualityId,
  inversion: ChordInversion = 0,
): string {
  const upper =
    qualityId === 'maj' || qualityId === 'aug' || qualityId === 'dom7' || qualityId === 'maj7';
  const base = upper ? ROMAN_NUMERALS[degree0]! : ROMAN_NUMERALS[degree0]!.toLowerCase();
  const suffix: Record<ChordQualityId, string> = {
    maj: '',
    min: '',
    dim: '°',
    aug: '⁺',
    dom7: '⁷',
    maj7: 'maj7',
    min7: '⁷',
    hdim7: 'ø⁷',
    dim7: '°⁷',
  };
  return `${base}${suffix[qualityId]}${inversion ? INVERSION_LETTERS[inversion] : ''}`;
}

export function qualitiesForScope(scope: ChordScope): readonly ChordQualitySpec[] {
  if (scope === 'triads') return CHORD_QUALITIES.filter((q) => !q.isSeventh);
  if (scope === 'sevenths') return CHORD_QUALITIES.filter((q) => q.isSeventh);
  return CHORD_QUALITIES;
}

export function generateChordQuestion(options: {
  kind: ChordQuestionKind;
  scope: ChordScope;
  quality?: ChordQualitySpec;
  rng?: () => number;
}): ChordQuestion {
  const rng = options.rng ?? Math.random;
  const pool = qualitiesForScope(options.scope);

  if (options.kind === 'ear') {
    const quality = options.quality ?? pickRandom(pool, rng);
    const inversion = Math.floor(rng() * (quality.isSeventh ? 4 : 3)) as ChordInversion;
    const root = spellEarRoot(50 + Math.floor(rng() * 10), quality.intervals);
    const pitches = buildInvertedChord(root, quality, inversion);
    return {
      kind: 'ear',
      quality,
      root,
      rootAscii: asciiOf(root),
      inversion,
      pitches,
      midis: pitches.map(midiOf),
      clef: midiOf(pitches[0]!) < 57 ? 'bass' : 'treble',
    };
  }
  if (options.kind === 'roman') {
    const majorKeys = keysForFilter({ modeFilter: 'major', maxFifths: 4 });
    const minorKeys = keysForFilter({ modeFilter: 'minor', maxFifths: 4 });
    for (let attempt = 0; attempt < 400; attempt++) {
      const mode: KeyMode = rng() < 0.6 ? 'major' : 'minor';
      const key = pickRandom(mode === 'major' ? majorKeys : minorKeys, rng);
      const degree = Math.floor(rng() * 7);
      const wantSeventh = options.scope === 'both' ? rng() < 0.5 : options.scope === 'sevenths';
      const qId = diatonicChordQuality(mode, degree, wantSeventh);
      if (!qId) continue;
      const quality = CHORD_QUALITIES.find((q) => q.id === qId)!;
      const tonic: SpelledPitch = {
        letter: key.tonicLetter,
        accidental: key.tonicAccidental,
        octave: 4,
      };
      const rootPitch = transposeSpelled(tonic, degree, HARMONIC_SCALE[mode][degree]!);
      const rootName = asciiOf(rootPitch);
      const maxInv = quality.isSeventh ? 4 : 3;
      const inversion = Math.floor(rng() * maxInv) as ChordInversion;
      const clef: ClefId = rng() < 0.5 ? 'treble' : 'bass';
      const placed = placeChordOnStave(rootName, quality, inversion, clef, rng);
      if (!placed) continue;
      return {
        kind: 'roman',
        quality,
        root: placed.root,
        rootAscii: rootName,
        inversion,
        pitches: placed.pitches,
        midis: placed.pitches.map(midiOf),
        clef,
        key,
        degree,
      };
    }
  }

  for (let attempt = 0; attempt < 400; attempt++) {
    const quality = options.quality ?? pickRandom(pool, rng);
    const rootName = pickRandom(ALL_ROOTS, rng);
    const maxInv = quality.isSeventh ? 4 : 3;
    const inversion = Math.floor(rng() * maxInv) as ChordInversion;
    const clef: ClefId = rng() < 0.5 ? 'treble' : 'bass';
    const placed = placeChordOnStave(rootName, quality, inversion, clef, rng);
    if (!placed) continue;
    return {
      kind: options.kind,
      quality,
      root: placed.root,
      rootAscii: rootName,
      inversion,
      pitches: placed.pitches,
      midis: placed.pitches.map(midiOf),
      clef,
    };
  }

  // Deterministic fallback (C major root position).
  const fallbackQuality = options.quality ?? pool[0]!;
  const fallbackRoot: SpelledPitch = { letter: 'C', accidental: 0, octave: 4 };
  const fallbackPitches = buildInvertedChord(fallbackRoot, fallbackQuality, 0);
  return {
    kind: options.kind,
    quality: fallbackQuality,
    root: fallbackRoot,
    rootAscii: 'C',
    inversion: 0,
    pitches: fallbackPitches,
    midis: fallbackPitches.map(midiOf),
    clef: 'treble',
  };
}

export function chordSummary(q: ChordQuestion): string {
  if (q.kind === 'roman' && q.key && q.degree !== undefined) {
    return `${formatRomanNumeral(q.degree, q.quality.id, q.inversion)} in ${q.key.name}`;
  }
  if (q.kind === 'ear') {
    return q.quality.label;
  }
  return `${formatPitch(q.root)} ${q.quality.shortLabel}, ${INVERSION_NAMES[q.inversion].toLowerCase()}`;
}
