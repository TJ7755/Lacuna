import { midiOf, pickRandom, samePitchSpelling, type SpelledPitch } from './pitch';
import { keysForFilter, scaleDegreePitch, type KeyMode, type KeySignature } from './keys';

export type DictationFocus = 'notes' | 'rhythm' | 'both';
export type NoteDurationBeats = 0.5 | 1 | 1.5 | 2;

export interface DictationNote {
  readonly pitch: SpelledPitch;
  readonly beats: NoteDurationBeats;
  /** Bar index 0..3. */
  readonly bar: number;
}

export interface DictationQuestion {
  readonly id: string;
  readonly focus: DictationFocus;
  readonly key: KeySignature;
  readonly beatsPerBar: 3 | 4;
  /** All 4 bars of melody. Bars 0 and 3 are given; bars 1 and 2 are the pupil's target. */
  readonly melody: readonly DictationNote[];
  /** Indices into `melody` belonging to bars 1..2 (the tested bars). */
  readonly targetIndices: readonly number[];
  /** Simple tonic/dominant bass pulse per bar for musical context. */
  readonly bassByBar: readonly SpelledPitch[];
}

const RHYTHM_PATTERNS_4: readonly (readonly NoteDurationBeats[])[] = [
  [1, 1, 1, 1],
  [2, 1, 1],
  [1, 1, 2],
  [1, 0.5, 0.5, 2],
  [1.5, 0.5, 1, 1],
];

const RHYTHM_PATTERNS_3: readonly (readonly NoteDurationBeats[])[] = [
  [1, 1, 1],
  [2, 1],
  [1, 2],
  [1, 0.5, 0.5, 1],
];

export function generateDictationQuestion(options: {
  focus?: DictationFocus;
  modeFilter?: 'both' | KeyMode;
  rng?: () => number;
}): DictationQuestion {
  const rng = options.rng ?? Math.random;
  const focus = options.focus ?? 'notes';
  const key = pickRandom(
    keysForFilter({ modeFilter: options.modeFilter ?? 'both', maxFifths: 2 }),
    rng,
  );
  const beatsPerBar: 3 | 4 = rng() < 0.7 ? 4 : 3;
  const patterns = beatsPerBar === 4 ? RHYTHM_PATTERNS_4 : RHYTHM_PATTERNS_3;

  const melody: DictationNote[] = [];
  const targetIndices: number[] = [];

  let degree = 1;
  const tonicOctave = 4;

  for (let bar = 0; bar < 4; bar++) {
    const rhythm: readonly NoteDurationBeats[] =
      focus === 'notes'
        ? beatsPerBar === 4
          ? [1, 1, 1, 1]
          : [1, 1, 1]
        : bar === 3
          ? beatsPerBar === 4
            ? [2, 2]
            : [1, 2]
          : pickRandom(patterns, rng);

    for (let i = 0; i < rhythm.length; i++) {
      const isLast = bar === 3 && i === rhythm.length - 1;
      if (isLast) {
        degree = 1;
      } else if (!(bar === 0 && i === 0)) {
        const delta = pickRandom([-2, -1, -1, 1, 1, 2], rng);
        degree = Math.max(1, Math.min(7, degree + delta));
      }
      const pitch = scaleDegreePitch(key, degree, tonicOctave, degree === 7 && bar === 3);
      const idx = melody.length;
      melody.push({ pitch, beats: rhythm[i]!, bar });
      if (bar === 1 || bar === 2) targetIndices.push(idx);
    }
  }

  const bassDegrees = [1, 4, 5, 1];
  const bassByBar = bassDegrees.map((deg) => {
    const p = scaleDegreePitch(key, deg, 3, false);
    return midiOf(p) > 55 ? { ...p, octave: p.octave - 1 } : p;
  });

  return {
    id: `dict:${focus}:${key.mode}`,
    focus,
    key,
    beatsPerBar,
    melody,
    targetIndices,
    bassByBar,
  };
}

export function checkDictationNotes(
  expected: readonly DictationNote[],
  actualPitches: readonly SpelledPitch[],
  actualBeats?: readonly NoteDurationBeats[],
  focus: DictationFocus = 'notes',
): boolean[] {
  return expected.map((exp, i) => {
    const p = actualPitches[i];
    const pitchOk = Boolean(p && samePitchSpelling(exp.pitch, p));
    const rhythmOk = !actualBeats || actualBeats[i] === exp.beats;
    if (focus === 'notes') return pitchOk;
    if (focus === 'rhythm') return rhythmOk;
    return pitchOk && rhythmOk;
  });
}
