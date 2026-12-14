import {
  formatPitch,
  pickRandom,
  transposeSpelled,
  type Accidental,
  type ClefId,
  type Letter,
  type SpelledPitch,
} from './pitch';
import { keysForFilter, scaleDegreePitch, type KeySignature } from './keys';

export type ChordQualityId = 'maj' | 'min' | 'dim' | 'aug' | 'dom7' | 'maj7' | 'min7' | 'dim7';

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
    label: 'Major triad',
    shortLabel: 'Major',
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
    label: 'Minor triad',
    shortLabel: 'Minor',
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
    label: 'Diminished triad',
    shortLabel: 'Diminished',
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
    label: 'Augmented triad',
    shortLabel: 'Augmented',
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
    shortLabel: 'Dom 7',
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
    shortLabel: 'Maj 7',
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
    shortLabel: 'Min 7',
    isSeventh: true,
    intervals: [
      [0, 0],
      [2, 3],
      [4, 7],
      [6, 10],
    ],
  },
  {
    id: 'dim7',
    skillId: 'chord:dim7',
    label: 'Diminished 7th',
    shortLabel: 'Dim 7',
    isSeventh: true,
    intervals: [
      [0, 0],
      [2, 3],
      [4, 6],
      [6, 9],
    ],
  },
];

export type ChordScope = 'triads' | 'sevenths' | 'both';
export type ChordQuestionKind = 'quality' | 'roman' | 'ear';

export interface ChordQuestion {
  readonly kind: ChordQuestionKind;
  readonly quality: ChordQualitySpec;
  readonly root: SpelledPitch;
  readonly pitches: readonly SpelledPitch[];
  readonly clef: ClefId;
  readonly key?: KeySignature;
  readonly roman?: string;
  readonly answerLabel: string;
  readonly options: readonly string[];
}

const CLEAN_ROOTS: readonly { letter: Letter; accidental: Accidental }[] = [
  { letter: 'C', accidental: 0 },
  { letter: 'D', accidental: 0 },
  { letter: 'E', accidental: -1 },
  { letter: 'E', accidental: 0 },
  { letter: 'F', accidental: 0 },
  { letter: 'G', accidental: 0 },
  { letter: 'A', accidental: -1 },
  { letter: 'A', accidental: 0 },
  { letter: 'B', accidental: -1 },
];

const ROMAN_MAJOR: readonly { degree: number; numeral: string; quality: ChordQualityId }[] = [
  { degree: 1, numeral: 'I', quality: 'maj' },
  { degree: 2, numeral: 'ii', quality: 'min' },
  { degree: 3, numeral: 'iii', quality: 'min' },
  { degree: 4, numeral: 'IV', quality: 'maj' },
  { degree: 5, numeral: 'V', quality: 'maj' },
  { degree: 6, numeral: 'vi', quality: 'min' },
  { degree: 7, numeral: 'vii°', quality: 'dim' },
];

const ROMAN_MINOR: readonly { degree: number; numeral: string; quality: ChordQualityId }[] = [
  { degree: 1, numeral: 'i', quality: 'min' },
  { degree: 2, numeral: 'ii°', quality: 'dim' },
  { degree: 4, numeral: 'iv', quality: 'min' },
  { degree: 5, numeral: 'V', quality: 'maj' },
  { degree: 6, numeral: 'VI', quality: 'maj' },
  { degree: 7, numeral: 'vii°', quality: 'dim' },
];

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
  if (options.kind === 'roman') {
    const key = pickRandom(keysForFilter({ modeFilter: 'both', maxFifths: 4 }), rng);
    const table = key.mode === 'major' ? ROMAN_MAJOR : ROMAN_MINOR;
    const picked = pickRandom(table, rng);
    const quality = CHORD_QUALITIES.find((q) => q.id === picked.quality)!;
    const root = scaleDegreePitch(key, picked.degree, 4, picked.degree === 7);
    const pitches = quality.intervals.map(([d, s]) => transposeSpelled(root, d, s));
    return {
      kind: 'roman',
      quality,
      root,
      pitches,
      clef: 'treble',
      key,
      roman: picked.numeral,
      answerLabel: picked.numeral,
      options: table.map((t) => t.numeral),
    };
  }

  const pool = qualitiesForScope(options.scope);
  const quality = options.quality ?? pickRandom(pool, rng);
  const clef: ClefId = rng() < 0.75 ? 'treble' : 'bass';
  const octave = clef === 'bass' ? 3 : 4;

  let root: SpelledPitch = { letter: 'C', accidental: 0, octave };
  let pitches: SpelledPitch[] = quality.intervals.map(([d, s]) => transposeSpelled(root, d, s));

  for (let attempt = 0; attempt < 30; attempt++) {
    const candidate = pickRandom(CLEAN_ROOTS, rng);
    const r: SpelledPitch = { ...candidate, octave };
    const built = quality.intervals.map(([d, s]) => transposeSpelled(r, d, s));
    if (built.every((p) => Math.abs(p.accidental) <= 1)) {
      root = r;
      pitches = built;
      break;
    }
  }

  return {
    kind: options.kind,
    quality,
    root,
    pitches,
    clef,
    answerLabel: quality.label,
    options: pool.map((q) => q.label),
  };
}

export function chordSummary(q: ChordQuestion): string {
  if (q.kind === 'roman' && q.key && q.roman) {
    return `${q.roman} in ${q.key.name} (${formatPitch(q.root)} ${q.quality.shortLabel.toLowerCase()})`;
  }
  return `${formatPitch(q.root)} ${q.quality.label.toLowerCase()}`;
}
