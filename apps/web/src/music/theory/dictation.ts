import { ALL_KEYS, scaleDegreePitch, type KeyMode } from './keys';
import { midiOf, staffStep } from './pitch';
import {
  printPartNotes,
  readTranspositionAnswer,
  type TranspositionSlot,
  type TranspositionTimeSig,
} from './transposition';
import type { ScheduledTone } from '../audio/pianoSynth';

export type DictationFocus = 'notes' | 'rhythm' | 'both';
type Meter = TranspositionTimeSig;
interface Beat {
  bar: number;
  start: number;
  dur: number;
}
export interface Entry extends TranspositionSlot {
  dur: number;
}
type Note = Beat & Entry & { midi: number | null; mark?: 'good' | 'bad' };
const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)]!;
const mod7 = (d: number) => ((d % 7) + 7) % 7;
function weighted(pairs: number[][]) {
  let remaining = Math.random() * pairs.reduce((sum, p) => sum + p[1]!, 0);
  for (const pair of pairs) {
    remaining -= pair[1]!;
    if (remaining < 0) return pair[0]!;
  }
  return pairs[0]![0]!;
}
// ---- Rhythm units (always start on a beat) ----
// q = crotchet, h = minim, dh = dotted minim, w = semibreve, qq = two quavers, dq = dotted crotchet + quaver
const UNITS: Record<string, number[]> = {
  q: [1],
  h: [2],
  dh: [3],
  w: [4],
  qq: [0.5, 0.5],
  dq: [1.5, 0.5],
};
const BAR_PATTERNS = {
  '4/4': {
    first: [
      ['q', 'q', 'q', 'q'],
      ['h', 'q', 'q'],
      ['q', 'q', 'h'],
      ['qq', 'q', 'q', 'q'],
      ['q', 'qq', 'q', 'q'],
      ['dq', 'q', 'q'],
      ['h', 'h'],
    ],
    mid: [
      ['q', 'q', 'q', 'q'],
      ['h', 'q', 'q'],
      ['q', 'q', 'h'],
      ['qq', 'q', 'q', 'q'],
      ['q', 'qq', 'q', 'q'],
      ['q', 'q', 'qq', 'q'],
      ['dq', 'q', 'q'],
      ['q', 'q', 'dq'],
      ['qq', 'qq', 'h'],
      ['dq', 'qq', 'q'],
      ['q', 'dq', 'q'],
      ['qq', 'q', 'h'],
      ['h', 'qq', 'q'],
      ['dq', 'h'],
    ],
    last: [['q', 'q', 'h'], ['h', 'h'], ['w'], ['qq', 'q', 'h'], ['dq', 'h']],
  },
  '3/4': {
    first: [
      ['q', 'q', 'q'],
      ['h', 'q'],
      ['qq', 'q', 'q'],
      ['q', 'qq', 'q'],
    ],
    mid: [
      ['q', 'q', 'q'],
      ['h', 'q'],
      ['q', 'h'],
      ['qq', 'q', 'q'],
      ['q', 'qq', 'q'],
      ['q', 'q', 'qq'],
      ['dq', 'q'],
      ['qq', 'qq', 'q'],
      ['dh'],
      ['q', 'dq'],
    ],
    last: [['dh'], ['q', 'h'], ['qq', 'h'], ['h', 'q']],
  },
};

// ---- Harmony: chord roots as scale degrees, one per chord slot ----
// 4/4: two chords per bar; 3/4: one chord per bar. Bar 3 ends on V, bar 4 is I.
const PROG = {
  '4/4': [
    [
      [0, 0],
      [0, 5],
      [0, 3],
      [0, 4],
    ],
    [
      [3, 4],
      [1, 4],
      [5, 3],
      [3, 0],
      [4, 5],
      [5, 1],
    ],
    [
      [0, 4],
      [5, 4],
      [1, 4],
      [3, 4],
      [0, 3],
    ],
    [[0, 0]],
  ],
  '3/4': [[[0]], [[3], [1], [5], [4], [3]], [[4], [4], [1]], [[0]]],
};
const chordDegs = (root: number) => [root, root + 2, root + 4].map(mod7);
function makeRhythm(ts: Meter) {
  const P = BAR_PATTERNS[ts];
  const bars = [pick(P.first), pick(P.mid), pick(P.mid), pick(P.last)];
  if (bars[1]!.join() === bars[2]!.join()) bars[2] = pick(P.mid); // some variety in the dictation bars
  return bars;
}

function makeProgression(ts: Meter, mode: KeyMode) {
  const P = PROG[ts];
  let slots = P.map((opts) => pick(opts)).flat();
  if (mode === 'minor') slots = slots.map((r) => (r === 1 ? 3 : r)); // no diminished ii in minor
  return slots;
}

// Melody: chord tones on chord changes, steps elsewhere; ends on the tonic
function makeMelody(ts: Meter, bars: string[][], prog: number[]) {
  const bpb = ts === '4/4' ? 4 : 3,
    slotLen = ts === '4/4' ? 2 : 3;
  const notes: Beat[] = [];
  bars.forEach((units, b) => {
    let t = 0;
    units.forEach((u) =>
      UNITS[u]!.forEach((d) => {
        notes.push({ bar: b, start: t, dur: d });
        t += d;
      }),
    );
  });
  const chordAt = (n: Beat) => prog[Math.floor((n.bar * bpb + n.start) / slotLen)]!;
  let best: { degs: number[]; score: number } | null = null;
  for (let attempt = 0; attempt < 80; attempt++) {
    const degs: number[] = [];
    let ok = true;
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i]!,
        ch = chordDegs(chordAt(n));
      const strong = (n.bar * bpb + n.start) % slotLen === 0;
      const onBeat = Number.isInteger(n.start);
      const last = i === notes.length - 1;
      let cands: number[][] = [];
      if (i === 0) cands = [0, 2, 4, 7].map((d) => [d, 1]);
      else {
        const p = degs[i - 1]!;
        for (let d = p - 4; d <= p + 4; d++) {
          if (d < -3 || d > 10) continue;
          const iv = Math.abs(d - p),
            isCT = ch.includes(mod7(d));
          let w = 0;
          if (last) w = mod7(d) === 0 && iv <= 2 ? 1 : 0;
          else if (strong) w = isCT ? (iv === 0 ? 0.3 : iv <= 2 ? 4 : iv <= 3 ? 1.5 : 0.6) : 0;
          else if (onBeat)
            w =
              iv === 1
                ? 4
                : iv === 2
                  ? isCT
                    ? 2
                    : 0.5
                  : iv === 0
                    ? 0.4
                    : isCT && iv <= 4
                      ? 0.6
                      : 0;
          else w = iv === 1 ? 5 : 0; // off-beat quavers move by step
          if (w > 0) cands.push([d, w]);
        }
      }
      if (!cands.length) {
        ok = false;
        break;
      }
      degs.push(weighted(cands));
    }
    if (!ok) continue;
    // quality
    const lo = Math.min(...degs),
      hi = Math.max(...degs);
    if (hi - lo > 9 || hi - lo < 4) continue;
    let score = 0;
    for (let i = 1; i < degs.length; i++) {
      const iv = Math.abs(degs[i]! - degs[i - 1]!);
      if (iv === 0) score += 3;
      if (iv >= 3) score += 0.3;
      if (
        i >= 2 &&
        Math.abs(degs[i - 1]! - degs[i - 2]!) >= 3 &&
        Math.sign(degs[i]! - degs[i - 1]!) === Math.sign(degs[i - 1]! - degs[i - 2]!) &&
        iv >= 2
      )
        score += 4; // leaps not followed by a turn
    }
    const mid = notes
      .map((n, i) => (n.bar === 1 || n.bar === 2 ? degs[i]! : null))
      .filter((x) => x !== null);
    if (new Set(mid).size < 3) score += 8; // bars 2–3 need some movement
    score += Math.random() * 2;
    if (!best || score < best.score) best = { degs: degs.slice(), score };
  }
  if (!best) return null;
  return notes.map((n, i) => ({ ...n, deg: best.degs[i]!, chord: chordAt(n) }));
}
export function generateDictationQuestion({
  focus,
  modeFilter,
}: {
  focus: DictationFocus;
  modeFilter: KeyMode | 'both';
}) {
  for (let attempt = 0; attempt < 120; attempt++) {
    const mode = modeFilter === 'both' ? (Math.random() < 0.7 ? 'major' : 'minor') : modeFilter;
    const fifths = pick(mode === 'major' ? [0, 1, 2, 3, -1, -2, -3] : [0, 1, 2, -1, -2, -3]);
    const key = ALL_KEYS.find((k) => k.mode === mode && k.fifths === fifths)!;
    const timeSig: Meter = Math.random() < 0.65 ? '4/4' : '3/4';
    const bpb = timeSig === '4/4' ? 4 : 3;
    const bars = makeRhythm(timeSig);
    const prog = makeProgression(timeSig, mode);
    const phrase = makeMelody(timeSig, bars, prog);
    if (!phrase) continue;
    const pitchAt = (deg: number, oct: number, raise: boolean) =>
      scaleDegreePitch(key, mod7(deg) + 1, oct + Math.floor(deg / 7), raise);
    const pitches = [4, 5, 3]
      .map((oct) =>
        phrase.map(({ deg, chord }, i) =>
          pitchAt(deg, oct, chord === 4 || phrase[i + 1]?.deg === deg + 1),
        ),
      )
      .find((ps) => ps.every((p) => staffStep(p, 'treble') >= -3 && staffStep(p, 'treble') <= 11));
    if (
      !pitches ||
      pitches.some((p, i) => {
        if (!i) return false;
        const prev = pitches[i - 1]!;
        const interval = Math.abs(midiOf(p) - midiOf(prev));
        return (
          interval === 6 ||
          interval > 7 ||
          (interval === 3 && Math.abs(staffStep(p, 'treble') - staffStep(prev, 'treble')) === 1)
        );
      })
    )
      continue;
    const printed = printPartNotes(
      { fifths: key.fifths, clef: 'treble', notes: pitches },
      timeSig,
      phrase.map((n) => n.dur),
    );
    const melody: Note[] = phrase.map(({ bar, start, dur }, i) => ({
      bar,
      start,
      dur,
      ...printed[i]!,
      midi: midiOf(pitches[i]!),
    }));
    const middle = melody.filter((n) => n.bar === 1 || n.bar === 2);
    if (middle.length < 4) continue;
    const pool = pitches.filter((_, i) => [1, 2].includes(melody[i]!.bar));
    const chords = prog.map((root, i) => {
      const tones = chordDegs(root).map((d) => midiOf(pitchAt(d, 3, root === 4)));
      const len = bpb === 4 ? 2 : 3;
      return {
        start: i * len,
        len,
        bass: 40 + ((tones[0]! + 8) % 12),
        triad: tones.map((m) => 53 + ((m + 7) % 12)).sort((a, b) => a - b),
      };
    });
    return {
      key,
      focus,
      id: 'dict:' + focus + ':' + mode,
      timeSig,
      bpb,
      melody,
      middle,
      pool,
      chords,
    };
  }
  throw new Error('Could not generate a dictation phrase');
}
export type DictationQuestion = ReturnType<typeof generateDictationQuestion>;

export function initialEntries(q: DictationQuestion): Entry[] {
  return q.focus === 'notes' ? q.middle.map((n) => ({ dur: n.dur, step: null, acc: '' })) : [];
}

export function readEntries(q: DictationQuestion, entries: Entry[]) {
  const rhythm = entries.map((e) => e.dur);
  const fifths = q.key.fifths;
  const printed =
    q.focus === 'rhythm'
      ? printPartNotes({ clef: 'treble', fifths, notes: q.pool }, q.timeSig, rhythm)
      : [];
  const pitches =
    q.focus === 'rhythm'
      ? q.pool
      : readTranspositionAnswer(fifths, entries, 'treble', q.timeSig, rhythm);
  let beat = 0;
  return entries.map((e, i): Note => {
    const pitch = pitches[i];
    const note = {
      ...e,
      ...printed[i],
      bar: 1 + Math.floor(beat / q.bpb),
      start: beat % q.bpb,
      midi: pitch ? midiOf(pitch) : null,
    };
    beat += e.dur;
    return note;
  });
}

export function markAnswer(q: DictationQuestion, notes: Note[]) {
  let octaves = 0;
  const marked = notes.map((note): Note => {
    const target = q.middle.find((n) => n.bar === note.bar && n.start === note.start);
    const pitch = note.midi === target?.midi;
    if (
      q.focus !== 'rhythm' &&
      !pitch &&
      target?.midi &&
      note.midi &&
      (note.midi - target.midi) % 12 === 0
    )
      octaves++;
    const ok =
      target && (q.focus === 'rhythm' || pitch) && (q.focus === 'notes' || note.dur === target.dur);
    return { ...note, mark: ok ? 'good' : 'bad' };
  });
  const wrong = marked.filter((n) => n.mark === 'bad').length;
  return { marked, wrong, octaves, correct: wrong === 0 && notes.length === q.middle.length };
}

export const beatSeconds = 60 / 76;
export function playback(q: DictationQuestion, notes: Note[], middleOnly: boolean) {
  const events: ScheduledTone[] = [];
  const offset = middleOnly ? q.bpb : 0;
  function add(midis: number[], beat: number, length: number, gain: number) {
    if (beat >= offset && beat < 4 * q.bpb - offset)
      events.push({
        midis,
        atSec: (beat - offset) * beatSeconds,
        durationSec: length * beatSeconds,
        gain,
      });
  }
  for (const n of notes) if (n.midi) add([n.midi], n.bar * q.bpb + n.start, n.dur * 0.97, 0.2);
  for (const c of q.chords) {
    add([c.bass], c.start, c.len, 0.13);
    for (let i = q.bpb === 3 ? 1 : 0; i < c.len; i++)
      add(c.triad, c.start + i, 0.9, 0.055 * Math.sqrt(3));
  }
  return events;
}
