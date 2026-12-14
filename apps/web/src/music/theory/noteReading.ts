import { CLEFS, fromDiatonicIndex, type ClefId, type SpelledPitch } from './pitch';

export interface NoteReadingQuestion {
  readonly clef: ClefId;
  readonly pitch: SpelledPitch;
  readonly skillId: string;
}

export function generateNoteReadingQuestion(options: {
  clef: ClefId;
  harder: boolean;
  band?: 'low' | 'staff' | 'high';
  excludeDiatonic?: number;
  rng?: () => number;
}): NoteReadingQuestion {
  const rng = options.rng ?? Math.random;
  const spec = CLEFS[options.clef];
  let [minD, maxD] = options.harder ? spec.hardRange : spec.easyRange;
  if (options.band === 'staff') {
    minD = spec.bottomLineDiatonic;
    maxD = minD + 8;
  } else if (options.band === 'low') maxD = spec.bottomLineDiatonic - 1;
  else if (options.band === 'high') minD = spec.bottomLineDiatonic + 9;
  let idx = minD + Math.floor(rng() * (maxD - minD + 1));
  if (options.excludeDiatonic !== undefined && idx === options.excludeDiatonic && maxD > minD) {
    idx = idx < maxD ? idx + 1 : minD;
  }
  const pitch = fromDiatonicIndex(idx, 0);
  const band =
    idx < spec.bottomLineDiatonic ? 'low' : idx > spec.bottomLineDiatonic + 8 ? 'high' : 'staff';
  return {
    clef: options.clef,
    pitch,
    skillId: `note:${options.clef}:${band}`,
  };
}
