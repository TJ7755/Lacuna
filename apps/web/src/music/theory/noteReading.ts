import {
  CLEFS,
  LETTER_SEMITONES,
  formatPitch,
  fromDiatonicIndex,
  type Accidental,
  type ClefId,
  type Letter,
  type SpelledPitch,
} from './pitch';
import { keyAccidentalForLetter } from './keys';

export type ShownAccidental = 'sharp' | 'flat' | 'natural' | null;

export interface NoteReadingQuestion {
  readonly clef: ClefId;
  readonly pitch: SpelledPitch;
  readonly fifths: number;
  readonly shownAccidental: ShownAccidental;
  readonly pitchClass: number;
  readonly step: number;
  readonly skillId: string;
}

const CAN_SHARP = new Set<Letter>(['C', 'D', 'F', 'G', 'A']);
const CAN_FLAT = new Set<Letter>(['D', 'E', 'G', 'A', 'B']);
const ACC_CHANCE = 0.4;
const MAX_SIG = 5;

export function pitchClassOf(pitch: Pick<SpelledPitch, 'letter' | 'accidental'>): number {
  return (((LETTER_SEMITONES[pitch.letter] + pitch.accidental) % 12) + 12) % 12;
}

export function noteReadingMistakeHint(q: NoteReadingQuestion): string | undefined {
  if (q.shownAccidental === 'natural') return 'Natural cancels the key signature';
  if (q.fifths !== 0 && !q.shownAccidental && q.pitch.accidental !== 0) {
    return `Key signature makes it ${formatPitch(q.pitch)}`;
  }
  return undefined;
}

export function generateNoteReadingQuestion(options: {
  clef: ClefId;
  harder: boolean;
  band?: 'low' | 'staff' | 'high';
  previous?: Pick<NoteReadingQuestion, 'step' | 'shownAccidental'>;
  rng?: () => number;
}): NoteReadingQuestion {
  const rng = options.rng ?? Math.random;
  const spec = CLEFS[options.clef];
  let lo = options.harder ? -7 : -3;
  let hi = options.harder ? 15 : 11;

  if (options.band === 'staff') {
    lo = 0;
    hi = 8;
  } else if (options.band === 'low') {
    hi = -1;
  } else if (options.band === 'high') {
    lo = 9;
  }

  for (let attempt = 0; attempt < 200; attempt++) {
    let fifths = 0;
    if (options.harder) {
      const sign = rng() < 0.5 ? 1 : -1;
      fifths = sign * (1 + Math.floor(rng() * MAX_SIG));
    }

    const step = lo + Math.floor(rng() * (hi - lo + 1));
    const base = fromDiatonicIndex(spec.bottomLineDiatonic + step, 0);
    const keyAcc = keyAccidentalForLetter(fifths, base.letter);

    let shownAccidental: ShownAccidental = null;
    if (rng() < ACC_CHANCE) {
      if (keyAcc !== 0) {
        shownAccidental = 'natural';
      } else {
        shownAccidental = rng() < 0.5 ? 'sharp' : 'flat';
      }
    }

    const accidental: Accidental =
      shownAccidental === 'natural'
        ? 0
        : shownAccidental === 'sharp'
          ? 1
          : shownAccidental === 'flat'
            ? -1
            : keyAcc;

    // Never generate enharmonic edge spellings that have no matching key (E#, B#, Cb, Fb).
    if (accidental === 1 && !CAN_SHARP.has(base.letter)) continue;
    if (accidental === -1 && !CAN_FLAT.has(base.letter)) continue;

    if (
      options.previous &&
      step === options.previous.step &&
      shownAccidental === options.previous.shownAccidental
    ) {
      continue;
    }

    const pitch: SpelledPitch = { ...base, accidental };
    const band = step < 0 ? 'low' : step > 8 ? 'high' : 'staff';
    return {
      clef: options.clef,
      pitch,
      fifths,
      shownAccidental,
      pitchClass: pitchClassOf(pitch),
      step,
      skillId: `note:${options.clef}:${band}`,
    };
  }

  // Deterministic fallback (C natural on the stave).
  const fallbackStep = Math.max(lo, Math.min(hi, 4));
  const fallbackPitch = fromDiatonicIndex(spec.bottomLineDiatonic + fallbackStep, 0);
  const band = fallbackStep < 0 ? 'low' : fallbackStep > 8 ? 'high' : 'staff';
  return {
    clef: options.clef,
    pitch: fallbackPitch,
    fifths: 0,
    shownAccidental: null,
    pitchClass: pitchClassOf(fallbackPitch),
    step: fallbackStep,
    skillId: `note:${options.clef}:${band}`,
  };
}
