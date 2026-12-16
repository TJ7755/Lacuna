import {
  LETTERS,
  midiOf,
  pickRandom,
  pitchFromStaffStep,
  samePitchSpelling,
  staffStep,
  transposeSpelled,
  type Accidental,
  type ClefId,
  type Letter,
  type SpelledPitch,
} from './pitch';
import { keyAccidentalForLetter } from './keys';

export type TranspositionDirection = 'concert-to-written' | 'written-to-concert';
export type TranspositionTimeSig = '4/4' | '3/4';
export type TranspositionAccidental = '' | '#' | 'b' | 'n';

export interface TransposingInstrument {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly intervalLabel: string;
  /** Interval from CONCERT pitch to WRITTEN pitch: [diatonicDelta, semitoneDelta]. */
  readonly concertToWritten: readonly [number, number];
  readonly concertClef: ClefId;
}

export const TRANSPOSING_INSTRUMENTS: readonly TransposingInstrument[] = [
  {
    id: 'tr:cor-anglais',
    name: 'Cor anglais',
    shortName: 'Cor anglais (in F)',
    intervalLabel: 'a perfect 5th',
    concertToWritten: [4, 7],
    concertClef: 'treble',
  },
  {
    id: 'tr:bb-clarinet',
    name: 'Clarinet in B♭',
    shortName: 'Clarinet in B♭',
    intervalLabel: 'a major 2nd',
    concertToWritten: [1, 2],
    concertClef: 'treble',
  },
  {
    id: 'tr:a-clarinet',
    name: 'Clarinet in A',
    shortName: 'Clarinet in A',
    intervalLabel: 'a minor 3rd',
    concertToWritten: [2, 3],
    concertClef: 'treble',
  },
  {
    id: 'tr:bb-trumpet',
    name: 'Trumpet in B♭',
    shortName: 'Trumpet in B♭',
    intervalLabel: 'a major 2nd',
    concertToWritten: [1, 2],
    concertClef: 'treble',
  },
  {
    id: 'tr:f-horn',
    name: 'French horn in F',
    shortName: 'Horn in F',
    intervalLabel: 'a perfect 5th',
    concertToWritten: [4, 7],
    concertClef: 'treble',
  },
  {
    id: 'tr:eb-alto-sax',
    name: 'Alto saxophone in E♭',
    shortName: 'Alto sax (in E♭)',
    intervalLabel: 'a major 6th',
    concertToWritten: [5, 9],
    concertClef: 'treble',
  },
  {
    id: 'tr:bb-tenor-sax',
    name: 'Tenor saxophone in B♭',
    shortName: 'Tenor sax (in B♭)',
    intervalLabel: 'a major 9th (an octave and a major 2nd)',
    concertToWritten: [8, 14],
    concertClef: 'bass',
  },
];

export interface TranspositionPart {
  readonly label: 'Concert pitch' | 'Written pitch';
  readonly clef: ClefId;
  readonly fifths: number;
  readonly notes: readonly SpelledPitch[];
}

export interface TranspositionQuestion {
  readonly instrument: TransposingInstrument;
  readonly direction: TranspositionDirection;
  readonly mode: 'major' | 'minor';
  readonly timeSig: TranspositionTimeSig;
  readonly rhythm: readonly number[];
  readonly concertKey: string;
  readonly writtenKey: string;
  readonly given: TranspositionPart;
  readonly target: TranspositionPart;
}

export interface TranspositionSlot {
  readonly step: number | null;
  readonly acc: TranspositionAccidental;
}

export interface PrintedStaveNote {
  readonly step: number;
  readonly acc: TranspositionAccidental;
}

export interface TranspositionEvaluation {
  readonly ok: boolean;
  readonly sigWrong: boolean;
  readonly marks: readonly boolean[];
  readonly summary: string;
  readonly detail: string;
}

const LETTER_PC: Readonly<Record<Letter, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const MAJOR_SIG: Readonly<Record<string, number>> = {
  C: 0,
  G: 1,
  D: 2,
  A: 3,
  E: 4,
  B: 5,
  'F#': 6,
  'C#': 7,
  F: -1,
  Bb: -2,
  Eb: -3,
  Ab: -4,
  Db: -5,
  Gb: -6,
  Cb: -7,
};

const MAJOR_TONICS = ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'Ab', 'Db'] as const;
const MINOR_TONICS = ['A', 'E', 'B', 'F#', 'C#', 'D', 'G', 'C', 'F', 'Bb'] as const;

const BARS: Readonly<
  Record<
    TranspositionTimeSig,
    { readonly mid: readonly (readonly number[])[]; readonly end: readonly (readonly number[])[] }
  >
> = {
  '4/4': {
    mid: [
      [1, 1, 1, 1],
      [2, 1, 1],
      [1, 1, 2],
      [0.5, 0.5, 1, 1, 1],
      [1, 0.5, 0.5, 1, 1],
      [1, 1, 0.5, 0.5, 1],
      [0.5, 0.5, 0.5, 0.5, 1, 1],
      [2, 0.5, 0.5, 1],
    ],
    end: [
      [1, 1, 2],
      [0.5, 0.5, 1, 2],
      [1, 0.5, 0.5, 2],
      [2, 2],
      [1, 1, 1, 1],
    ],
  },
  '3/4': {
    mid: [
      [1, 1, 1],
      [2, 1],
      [0.5, 0.5, 1, 1],
      [1, 0.5, 0.5, 1],
      [1, 1, 0.5, 0.5],
      [0.5, 0.5, 0.5, 0.5, 1],
    ],
    end: [[1, 2], [3], [0.5, 0.5, 2], [1, 1, 1]],
  },
};

const SCALE_STEPS: Readonly<Record<'major' | 'minor', readonly number[]>> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
};

function weightedPick<T>(pairs: readonly (readonly [T, number])[], rng: () => number): T {
  const total = pairs.reduce((s, p) => s + p[1], 0);
  let r = rng() * total;
  for (const [val, w] of pairs) {
    r -= w;
    if (r < 0) return val;
  }
  return pairs[0]![0];
}

function asciiName(p: { letter: Letter; accidental: Accidental }): string {
  if (p.accidental > 0) return p.letter + '#'.repeat(p.accidental);
  if (p.accidental < 0) return p.letter + 'b'.repeat(-p.accidental);
  return p.letter;
}

function prettyName(p: { letter: Letter; accidental: Accidental }): string {
  if (p.accidental > 0) return p.letter + '♯'.repeat(p.accidental);
  if (p.accidental < 0) return p.letter + '♭'.repeat(-p.accidental);
  return p.letter;
}

function parseTonic(s: string): SpelledPitch {
  const letter = s[0] as Letter;
  const accidental: Accidental = s.includes('#') ? 1 : s.includes('b') ? -1 : 0;
  return { letter, accidental, octave: 4 };
}

function keyFifths(tonic: SpelledPitch, mode: 'major' | 'minor'): number | null {
  const majorTonic = mode === 'major' ? tonic : transposeSpelled(tonic, 2, 3);
  const key = asciiName(majorTonic);
  return key in MAJOR_SIG ? MAJOR_SIG[key]! : null;
}

interface MelodyDegree {
  d: number;
  raise: boolean;
}

function makeMelodyDegrees(
  mode: 'major' | 'minor',
  count: number,
  rng: () => number,
): MelodyDegree[] | null {
  const stepWeights: readonly (readonly [number, number])[] = [
    [1, 5],
    [-1, 5],
    [2, 2],
    [-2, 2],
    [3, 1],
    [-3, 1],
    [4, 0.6],
    [-4, 0.6],
    [0, 0.4],
  ];

  for (let attempt = 0; attempt < 200; attempt++) {
    const degs: number[] = [pickRandom([0, 2, 4, 7], rng)];
    for (let i = 1; i < count - 1; i++) {
      degs.push(degs[i - 1]! + weightedPick(stepWeights, rng));
    }
    const last = degs[count - 2]!;
    const end = Math.abs(last - 0) <= Math.abs(last - 7) ? 0 : 7;
    if (Math.abs(last - end) > 2) continue;
    degs.push(end);

    const minD = Math.min(...degs);
    const maxD = Math.max(...degs);
    if (minD < -3 || maxD > 10) continue;
    if (maxD - minD < 4) continue;
    if (new Set(degs).size < 4) continue;

    const out: MelodyDegree[] = degs.map((d) => ({ d, raise: false }));
    if (mode === 'minor') {
      for (let i = 0; i < out.length - 1; i++) {
        const cur = out[i]!;
        const nxt = out[i + 1]!;
        const dm = ((cur.d % 7) + 7) % 7;
        if (dm === 6 && nxt.d === cur.d + 1) cur.raise = true;
      }
      for (let i = 0; i < out.length - 1; i++) {
        const cur = out[i]!;
        const nxt = out[i + 1]!;
        const dm = ((cur.d % 7) + 7) % 7;
        if (dm === 5 && nxt.raise && nxt.d === cur.d + 1) cur.raise = true;
        if (
          dm === 5 &&
          !nxt.raise &&
          ((nxt.d % 7) + 7) % 7 === 6 &&
          i + 2 < out.length &&
          out[i + 2]!.d === nxt.d + 1
        ) {
          cur.raise = true;
          nxt.raise = true;
        }
      }
      // Never an augmented 2nd between natural 6th and raised 7th
      let bad = false;
      for (let i = 0; i < out.length - 1; i++) {
        const a = out[i]!;
        const b = out[i + 1]!;
        const am = ((a.d % 7) + 7) % 7;
        const bm = ((b.d % 7) + 7) % 7;
        if (
          Math.abs(a.d - b.d) === 1 &&
          ((am === 5 && !a.raise && bm === 6 && b.raise) ||
            (am === 6 && a.raise && bm === 5 && !b.raise))
        ) {
          bad = true;
          break;
        }
      }
      if (bad) continue;
    }
    return out;
  }
  return null;
}

function degreeToPitch(
  tonic: SpelledPitch,
  mode: 'major' | 'minor',
  deg: MelodyDegree,
  baseOctave: number,
): SpelledPitch | null {
  const tonicLi = LETTERS.indexOf(tonic.letter);
  const d = deg.d;
  const dm = ((d % 7) + 7) % 7;
  const tonicMidi = 12 * (baseOctave + 1) + LETTER_PC[tonic.letter] + tonic.accidental;
  const midi = tonicMidi + 12 * Math.floor(d / 7) + SCALE_STEPS[mode][dm]! + (deg.raise ? 1 : 0);
  const li = (tonicLi + dm) % 7;
  const octave = baseOctave + Math.floor((tonicLi + d) / 7);
  const letter = LETTERS[li]!;
  const alter = midi - (12 * (octave + 1) + LETTER_PC[letter]);
  if (alter < -1 || alter > 1) return null;
  return { letter, accidental: alter as Accidental, octave };
}

function fitsStave(notes: readonly SpelledPitch[], clef: ClefId): boolean {
  return notes.every((n) => {
    const s = staffStep(n, clef);
    return s >= -3 && s <= 11;
  });
}

export function generateTranspositionQuestion(options: {
  instrument?: TransposingInstrument;
  instrumentIds?: readonly string[];
  directionMode?: 'both' | TranspositionDirection;
  rng?: () => number;
}): TranspositionQuestion {
  const rng = options.rng ?? Math.random;
  const pool =
    options.instrumentIds && options.instrumentIds.length > 0
      ? TRANSPOSING_INSTRUMENTS.filter((i) => options.instrumentIds!.includes(i.id))
      : TRANSPOSING_INSTRUMENTS;
  const instrument =
    options.instrument ?? pickRandom(pool.length > 0 ? pool : TRANSPOSING_INSTRUMENTS, rng);

  const [dDelta, sDelta] = instrument.concertToWritten;

  for (let attempt = 0; attempt < 300; attempt++) {
    const mode: 'major' | 'minor' = rng() < 0.7 ? 'major' : 'minor';
    const tonic = parseTonic(pickRandom(mode === 'major' ? MAJOR_TONICS : MINOR_TONICS, rng));
    const writtenTonic = transposeSpelled(tonic, dDelta, sDelta);
    const concertFifths = keyFifths(tonic, mode);
    const writtenFifths = keyFifths(writtenTonic, mode);
    if (
      concertFifths === null ||
      writtenFifths === null ||
      Math.abs(concertFifths) > 5 ||
      Math.abs(writtenFifths) > 5
    ) {
      continue;
    }

    const timeSig: TranspositionTimeSig = rng() < 0.65 ? '4/4' : '3/4';
    const rhythm = [...pickRandom(BARS[timeSig].mid, rng), ...pickRandom(BARS[timeSig].end, rng)];
    const degs = makeMelodyDegrees(mode, rhythm.length, rng);
    if (!degs) continue;

    const octs = [2, 3, 4, 5].sort(() => rng() - 0.5);
    for (const baseOct of octs) {
      const concert: SpelledPitch[] = [];
      let valid = true;
      for (const dg of degs) {
        const p = degreeToPitch(tonic, mode, dg, baseOct);
        if (!p) {
          valid = false;
          break;
        }
        concert.push(p);
      }
      if (!valid) continue;

      const written = concert.map((n) => transposeSpelled(n, dDelta, sDelta));
      if (written.some((n) => Math.abs(n.accidental) > 1)) continue;
      if (!fitsStave(concert, instrument.concertClef) || !fitsStave(written, 'treble')) continue;

      const direction: TranspositionDirection =
        options.directionMode && options.directionMode !== 'both'
          ? options.directionMode
          : rng() < 0.5
            ? 'concert-to-written'
            : 'written-to-concert';

      const concertPart: TranspositionPart = {
        label: 'Concert pitch',
        clef: instrument.concertClef,
        fifths: concertFifths,
        notes: concert,
      };
      const writtenPart: TranspositionPart = {
        label: 'Written pitch',
        clef: 'treble',
        fifths: writtenFifths,
        notes: written,
      };

      return {
        instrument,
        direction,
        mode,
        timeSig,
        rhythm,
        concertKey: `${prettyName(tonic)} ${mode}`,
        writtenKey: `${prettyName(writtenTonic)} ${mode}`,
        given: direction === 'concert-to-written' ? concertPart : writtenPart,
        target: direction === 'concert-to-written' ? writtenPart : concertPart,
      };
    }
  }

  // Deterministic fallback in C major (guaranteed to succeed for every instrument)
  const fallbackOct = instrument.concertClef === 'bass' ? 3 : 4;
  const fallbackRhythm = [1, 1, 1, 1, 1, 1, 2];
  const fallbackConcert: SpelledPitch[] = [
    { letter: 'C', accidental: 0, octave: fallbackOct },
    { letter: 'D', accidental: 0, octave: fallbackOct },
    { letter: 'E', accidental: 0, octave: fallbackOct },
    { letter: 'F', accidental: 0, octave: fallbackOct },
    { letter: 'G', accidental: 0, octave: fallbackOct },
    { letter: 'E', accidental: 0, octave: fallbackOct },
    { letter: 'C', accidental: 0, octave: fallbackOct },
  ];
  const fallbackWritten = fallbackConcert.map((n) => transposeSpelled(n, dDelta, sDelta));
  const writtenTonic = transposeSpelled({ letter: 'C', accidental: 0, octave: 4 }, dDelta, sDelta);
  const writtenFifths = keyFifths(writtenTonic, 'major') ?? 0;
  const direction: TranspositionDirection =
    options.directionMode && options.directionMode !== 'both'
      ? options.directionMode
      : 'concert-to-written';
  const concertPart: TranspositionPart = {
    label: 'Concert pitch',
    clef: instrument.concertClef,
    fifths: 0,
    notes: fallbackConcert,
  };
  const writtenPart: TranspositionPart = {
    label: 'Written pitch',
    clef: 'treble',
    fifths: writtenFifths,
    notes: fallbackWritten,
  };
  return {
    instrument,
    direction,
    mode: 'major',
    timeSig: '4/4',
    rhythm: fallbackRhythm,
    concertKey: 'C major',
    writtenKey: `${prettyName(writtenTonic)} major`,
    given: direction === 'concert-to-written' ? concertPart : writtenPart,
    target: direction === 'concert-to-written' ? writtenPart : concertPart,
  };
}

/** Printed accidentals for a melody, respecting key signature and bar-scoped accidentals. */
export function printPartNotes(
  part: Omit<TranspositionPart, 'label'>,
  timeSig: TranspositionTimeSig,
  rhythm: readonly number[],
): PrintedStaveNote[] {
  const bpb = timeSig === '4/4' ? 4 : 3;
  let beat = 0;
  let barState = new Map<string, Accidental>();

  return part.notes.map((n, i) => {
    if (beat % bpb === 0) barState = new Map();
    const key = `${n.letter}${n.octave}`;
    const current = barState.get(key) ?? keyAccidentalForLetter(part.fifths, n.letter);
    let acc: TranspositionAccidental = '';
    if (n.accidental !== current) {
      acc = n.accidental === 1 ? '#' : n.accidental === -1 ? 'b' : 'n';
      barState.set(key, n.accidental);
    }
    beat += rhythm[i] ?? 1;
    return { step: staffStep(n, part.clef), acc };
  });
}

/** Interpret a written answer stave note-by-note using its key signature and bar-scoped accidentals. */
export function readTranspositionAnswer(
  fifths: number,
  slots: readonly TranspositionSlot[],
  clef: ClefId,
  timeSig: TranspositionTimeSig,
  rhythm: readonly number[],
): (SpelledPitch | null)[] {
  const bpb = timeSig === '4/4' ? 4 : 3;
  let beat = 0;
  let barState = new Map<string, Accidental>();

  return slots.map((slot, i) => {
    if (beat % bpb === 0) barState = new Map();
    beat += rhythm[i] ?? 1;
    if (slot.step === null) return null;
    const basePitch = pitchFromStaffStep(slot.step, clef, 0);
    const key = `${basePitch.letter}${basePitch.octave}`;
    let alter: Accidental = barState.get(key) ?? keyAccidentalForLetter(fifths, basePitch.letter);
    if (slot.acc) {
      alter = slot.acc === '#' ? 1 : slot.acc === 'b' ? -1 : 0;
      barState.set(key, alter);
    }
    return { letter: basePitch.letter, accidental: alter, octave: basePitch.octave };
  });
}

export function formatFifthsLabel(fifths: number): string {
  if (fifths === 0) return 'None';
  return `${Math.abs(fifths)}${fifths > 0 ? '♯' : '♭'}`;
}

export function nearestStaffStepForLetter(letter: Letter, clef: ClefId, refStep: number): number {
  let best = refStep;
  let bestDist = Infinity;
  for (let s = -6; s <= 14; s++) {
    const p = pitchFromStaffStep(s, clef, 0);
    if (p.letter === letter) {
      const dist = Math.abs(s - refStep);
      if (dist < bestDist) {
        bestDist = dist;
        best = s;
      }
    }
  }
  return best;
}

export function evaluateTranspositionAnswer(
  question: TranspositionQuestion,
  answerFifths: number,
  slots: readonly TranspositionSlot[],
): TranspositionEvaluation {
  const read = readTranspositionAnswer(
    answerFifths,
    slots,
    question.target.clef,
    question.timeSig,
    question.rhythm,
  );
  const marks = read.map((p, i) => {
    const exp = question.target.notes[i];
    return Boolean(p && exp && samePitchSpelling(p, exp));
  });
  const sigWrong = answerFifths !== question.target.fifths;
  const ok = marks.every(Boolean) && !sigWrong;

  const toW = question.direction === 'concert-to-written';
  const shortExplain = `${question.instrument.name} sounds ${question.instrument.intervalLabel} lower than written, so ${toW ? 'written pitch is' : 'concert pitch is'} ${question.instrument.intervalLabel} ${toW ? 'higher' : 'lower'}.`;

  if (ok) {
    return {
      ok: true,
      sigWrong: false,
      marks,
      summary: 'Exact transposition',
      detail: shortExplain,
    };
  }

  const octOff = (i: number, delta: number): boolean => {
    const got = read[i];
    const exp = question.target.notes[i];
    return Boolean(
      got &&
      exp &&
      got.letter === exp.letter &&
      got.accidental === exp.accidental &&
      got.octave === exp.octave + delta,
    );
  };

  const wrongIdx = marks.map((m, i) => (m ? -1 : i)).filter((i) => i >= 0);
  const low = wrongIdx.filter((i) => octOff(i, -1)).length;
  const high = wrongIdx.filter((i) => octOff(i, 1)).length;
  const other = wrongIdx.length - low - high;

  const plural = (n: number, one: string, many: string) =>
    `${n} note${n === 1 ? ` ${one}` : `s ${many}`}`;

  const parts: string[] = [];
  if (sigWrong) parts.push('the key signature is wrong');
  if (!other && (low || high) && !(low && high) && wrongIdx.length === marks.length) {
    parts.push(`the notes are right but an octave too ${low ? 'low' : 'high'}`);
  } else {
    if (other) parts.push(`${plural(other, 'is', 'are')} wrong`);
    if (low) parts.push(`${plural(low, 'is', 'are')} the right note but an octave too low`);
    if (high) parts.push(`${plural(high, 'is', 'are')} the right note but an octave too high`);
  }

  const list =
    parts.length > 1
      ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
      : (parts[0] ?? 'check your answer');
  const summary = list.charAt(0).toUpperCase() + list.slice(1);
  const detail =
    low || high
      ? `${question.instrument.name}: ${toW ? `written pitch is ${question.instrument.intervalLabel} higher than concert pitch` : `concert pitch is ${question.instrument.intervalLabel} lower than written pitch`}.`
      : `${toW ? question.concertKey : question.writtenKey} (${formatFifthsLabel(question.given.fifths)}) → ${toW ? question.writtenKey : question.concertKey} (${formatFifthsLabel(question.target.fifths)}).`;

  return {
    ok: false,
    sigWrong,
    marks,
    summary,
    detail,
  };
}

/** Build timed playback events for a melody (always sounds at concert pitch). */
export function transpositionPlaybackEvents(
  question: TranspositionQuestion,
  beatSec = 0.42,
): { midis: number[]; atSec: number; durationSec: number }[] {
  const concertNotes =
    question.direction === 'concert-to-written' ? question.given.notes : question.target.notes;
  let beat = 0;
  return concertNotes.map((p, i) => {
    const dur = question.rhythm[i] ?? 1;
    const ev = {
      midis: [midiOf(p)],
      atSec: beat * beatSec,
      durationSec: Math.max(0.14, dur * beatSec * 0.92),
    };
    beat += dur;
    return ev;
  });
}
