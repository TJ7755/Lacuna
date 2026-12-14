import {
  pickRandom,
  samePitchSpelling,
  transposeSpelled,
  type ClefId,
  type SpelledPitch,
} from './pitch';
import { keysForFilter, scaleDegreePitch, type KeySignature } from './keys';

export type TranspositionDirection = 'concert-to-written' | 'written-to-concert';

export interface TransposingInstrument {
  readonly id: string;
  readonly name: string;
  readonly pitchLabel: string;
  /** Interval from CONCERT pitch to WRITTEN pitch: [diatonicDelta, semitoneDelta]. */
  readonly concertToWritten: readonly [number, number];
  readonly clef: ClefId;
}

export const TRANSPOSING_INSTRUMENTS: readonly TransposingInstrument[] = [
  {
    id: 'tr:bb-clarinet',
    name: 'B♭ Clarinet',
    pitchLabel: 'in B♭ (written a major 2nd higher)',
    concertToWritten: [1, 2],
    clef: 'treble',
  },
  {
    id: 'tr:bb-trumpet',
    name: 'B♭ Trumpet',
    pitchLabel: 'in B♭ (written a major 2nd higher)',
    concertToWritten: [1, 2],
    clef: 'treble',
  },
  {
    id: 'tr:f-horn',
    name: 'French Horn in F',
    pitchLabel: 'in F (written a perfect 5th higher)',
    concertToWritten: [4, 7],
    clef: 'treble',
  },
  {
    id: 'tr:a-clarinet',
    name: 'A Clarinet',
    pitchLabel: 'in A (written a minor 3rd higher)',
    concertToWritten: [2, 3],
    clef: 'treble',
  },
  {
    id: 'tr:eb-alto-sax',
    name: 'E♭ Alto Saxophone',
    pitchLabel: 'in E♭ (written a major 6th higher)',
    concertToWritten: [5, 9],
    clef: 'treble',
  },
];

export interface TranspositionQuestion {
  readonly instrument: TransposingInstrument;
  readonly direction: TranspositionDirection;
  readonly key: KeySignature;
  readonly sourceNotes: readonly SpelledPitch[];
  readonly targetNotes: readonly SpelledPitch[];
}

export function generateTranspositionQuestion(options: {
  instrument?: TransposingInstrument;
  directionMode?: 'both' | TranspositionDirection;
  noteCount?: number;
  rng?: () => number;
}): TranspositionQuestion {
  const rng = options.rng ?? Math.random;
  const instrument = options.instrument ?? pickRandom(TRANSPOSING_INSTRUMENTS, rng);
  const direction: TranspositionDirection =
    options.directionMode && options.directionMode !== 'both'
      ? options.directionMode
      : rng() < 0.5
        ? 'concert-to-written'
        : 'written-to-concert';

  const key = pickRandom(keysForFilter({ modeFilter: 'major', maxFifths: 2 }), rng);
  const count = options.noteCount ?? 4;
  const [dDelta, sDelta] = instrument.concertToWritten;
  const sign = direction === 'concert-to-written' ? 1 : -1;

  // Build a stepwise melodic contour that stays comfortable on the treble stave in both parts.
  const baseOctave = direction === 'concert-to-written' ? 4 : 4;
  const sourceNotes: SpelledPitch[] = [];
  const targetNotes: SpelledPitch[] = [];

  let degree = pickRandom([1, 2, 3, 5], rng);
  for (let i = 0; i < count; i++) {
    const src = scaleDegreePitch(key, degree, baseOctave, false);
    const shifted = transposeSpelled(src, dDelta * sign, sDelta * sign);
    sourceNotes.push(src);
    targetNotes.push(shifted);
    const step = pickRandom([-2, -1, 1, 2], rng);
    degree = Math.max(1, Math.min(7, degree + step));
  }

  return { instrument, direction, key, sourceNotes, targetNotes };
}

export function checkTranspositionAnswer(
  expected: readonly SpelledPitch[],
  actual: readonly SpelledPitch[],
): boolean[] {
  return expected.map((exp, i) => {
    const got = actual[i];
    return Boolean(got && samePitchSpelling(exp, got));
  });
}
