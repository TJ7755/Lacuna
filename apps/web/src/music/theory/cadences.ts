import { LETTERS, pickRandom, type Accidental, type Letter, type SpelledPitch } from './pitch';
import { ALL_KEYS, type KeyMode, type KeySignature } from './keys';

const LETTER_PC: Readonly<Record<Letter, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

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

/** GCSE key range (up to 4 sharps/flats), ordered flats to sharps so relative keys align. */
export const CADENCE_MAJOR_KEYS: readonly KeySignature[] = ALL_KEYS.filter(
  (k) => k.mode === 'major' && Math.abs(k.fifths) <= 4,
).sort((a, b) => a.fifths - b.fifths);

export const CADENCE_MINOR_KEYS: readonly KeySignature[] = ALL_KEYS.filter(
  (k) => k.mode === 'minor' && Math.abs(k.fifths) <= 4,
).sort((a, b) => a.fifths - b.fifths);

interface CadenceChord {
  readonly degree: number;
  readonly key: KeySignature;
  readonly numeral: string;
  readonly beats: 1 | 2 | 4;
  readonly startBeat: number;
  readonly pivot: boolean;
  /** SATB MIDI pitches: [bass, tenor, alto, soprano]. */
  readonly voices: readonly [number, number, number, number];
  readonly soprano: SpelledPitch;
}

export interface CadenceQuestion {
  readonly cadence: CadenceSpec;
  readonly key: KeySignature;
  readonly endKey: KeySignature;
  readonly modulates: boolean;
  readonly modulationTarget: 'relative minor' | 'relative major' | 'dominant' | null;
  readonly chords: readonly CadenceChord[];
  readonly cadenceRomans: string;
  readonly pivotSummary: string | null;
}

const SCALE_STEPS: Readonly<Record<KeyMode, readonly number[]>> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
};

const ROMAN: Readonly<Record<KeyMode, Readonly<Record<number, string>>>> = {
  major: { 0: 'I', 1: 'ii', 3: 'IV', 4: 'V', 5: 'vi' },
  minor: { 0: 'i', 3: 'iv', 4: 'V', 5: 'VI' },
};

const NEXT_DEGREE: Readonly<Record<KeyMode, Readonly<Record<number, readonly number[]>>>> = {
  major: {
    0: [3, 1, 4, 5],
    1: [4],
    3: [4, 0, 1],
    4: [0, 5],
    5: [3, 1],
  },
  minor: {
    0: [3, 4, 5],
    3: [4, 0],
    4: [0, 5],
    5: [3],
  },
};

const BAR_RHYTHMS: readonly (readonly (1 | 2)[])[] = [
  [1, 1, 1, 1],
  [1, 1, 1, 1],
  [2, 1, 1],
  [1, 1, 2],
  [2, 2],
];

const HALF_RHYTHMS: readonly (readonly (1 | 2)[])[] = [[1, 1], [2], [1, 1]];

interface ModulationSpec {
  readonly to: 'relative minor' | 'relative major' | 'dominant';
  readonly mode: KeyMode;
  readonly sigShift: number;
  readonly pivots: Readonly<Record<number, number>>;
}

const MODULATIONS: Readonly<Record<KeyMode, readonly ModulationSpec[]>> = {
  major: [
    { to: 'relative minor', mode: 'minor', sigShift: 0, pivots: { 1: 3, 3: 5, 5: 0 } },
    { to: 'dominant', mode: 'major', sigShift: 1, pivots: { 0: 3, 5: 1 } },
  ],
  minor: [
    { to: 'relative major', mode: 'major', sigShift: 0, pivots: { 0: 5, 3: 1, 5: 3 } },
    { to: 'dominant', mode: 'minor', sigShift: 1, pivots: { 0: 3 } },
  ],
};

function keyTonicPc(key: KeySignature): number {
  return (LETTER_PC[key.tonicLetter] + key.tonicAccidental + 12) % 12;
}

function keyTonicLetterIndex(key: KeySignature): number {
  return LETTERS.indexOf(key.tonicLetter);
}

interface ChordTone {
  readonly degree: number;
  readonly pc: number;
  readonly role: 0 | 1 | 2;
}

function chordTones(key: KeySignature, deg: number): readonly ChordTone[] {
  const tonicPc = keyTonicPc(key);
  const steps = SCALE_STEPS[key.mode];
  return ([0, 2, 4] as const).map((offset, idx) => {
    const d = (deg + offset) % 7;
    let pc = (tonicPc + steps[d]!) % 12;
    if (key.mode === 'minor' && deg === 4 && d === 6) {
      pc = (pc + 1) % 12; // Raised leading note in V
    }
    return { degree: d, pc, role: idx as 0 | 1 | 2 };
  });
}

function cadenceChords(
  mode: KeyMode,
  cadence: CadenceId,
  rng: () => number,
): readonly [number, number] {
  if (cadence === 'perfect') return [4, 0];
  if (cadence === 'plagal') return [3, 0];
  if (cadence === 'interrupted') return [4, 5];
  const pen = pickRandom(mode === 'major' ? [0, 1, 3] : [0, 3], rng);
  return [pen, 4];
}

interface RawProgression {
  readonly chords: readonly number[];
  readonly keys?: readonly KeySignature[];
  readonly beats: readonly (1 | 2 | 4)[];
  readonly pivot?: number;
}

function makeProgression(
  key: KeySignature,
  cadence: CadenceId,
  rng: () => number,
): RawProgression | null {
  const [pen, fin] = cadenceChords(key.mode, cadence, rng);
  const durs: (1 | 2)[] = [
    ...pickRandom(BAR_RHYTHMS, rng),
    ...pickRandom(BAR_RHYTHMS, rng),
    ...pickRandom(HALF_RHYTHMS, rng),
  ];
  const next = NEXT_DEGREE[key.mode];

  for (let attempt = 0; attempt < 500; attempt++) {
    const seq: number[] = [0];
    for (let i = 1; i < durs.length; i++) {
      seq.push(pickRandom(next[seq[i - 1]!]!, rng));
    }
    const last = seq[seq.length - 1]!;
    if (!next[last]!.includes(pen)) continue;
    return {
      chords: [...seq, pen, fin],
      beats: [...durs, 2, 4],
    };
  }
  return null;
}

function targetKeyForModulation(home: KeySignature, mod: ModulationSpec): KeySignature | null {
  const pool = mod.mode === 'major' ? CADENCE_MAJOR_KEYS : CADENCE_MINOR_KEYS;
  return pool.find((k) => k.fifths === home.fifths + mod.sigShift) ?? null;
}

function makeModulation(
  home: KeySignature,
  mod: ModulationSpec,
  newKey: KeySignature,
  rng: () => number,
): RawProgression | null {
  const durs: (1 | 2)[] = [
    ...pickRandom(BAR_RHYTHMS, rng),
    ...pickRandom(BAR_RHYTHMS, rng),
    ...pickRandom(HALF_RHYTHMS, rng),
  ];
  const len = durs.length;
  const pivotHomeOptions = Object.keys(mod.pivots).map(Number);

  for (let attempt = 0; attempt < 500; attempt++) {
    const p = len - 1 - Math.floor(rng() * 2);
    if (p < 4) continue;
    const seq: number[] = [0];
    for (let i = 1; i < p; i++) {
      seq.push(pickRandom(NEXT_DEGREE[home.mode][seq[i - 1]!]!, rng));
    }
    const ph = pickRandom(pivotHomeOptions, rng);
    if (!NEXT_DEGREE[home.mode][seq[p - 1]!]!.includes(ph)) continue;
    const newSeq: number[] = [mod.pivots[ph]!];
    for (let i = p + 1; i < len; i++) {
      newSeq.push(pickRandom(NEXT_DEGREE[newKey.mode][newSeq[newSeq.length - 1]!]!, rng));
    }
    if (!NEXT_DEGREE[newKey.mode][newSeq[newSeq.length - 1]!]!.includes(4)) continue;
    if (newSeq.slice(1).includes(4) || newSeq.slice(1).includes(0)) continue;
    return {
      chords: [...seq, ...newSeq, 4, 0],
      keys: [...seq.map(() => home), ...newSeq.map(() => newKey), newKey, newKey],
      beats: [...durs, 2, 4],
      pivot: p,
    };
  }
  return null;
}

const VOICE_RANGE = {
  b: [40, 60] as const,
  t: [48, 67] as const,
  a: [55, 74] as const,
  s: [60, 79] as const,
};

interface CandidateVoicing {
  readonly v: readonly [number, number, number, number];
  readonly d: readonly [number, number, number, number];
  readonly cost: number;
}

function candidateVoicings(key: KeySignature, deg: number, isFinal: boolean): CandidateVoicing[] {
  const tones = chordTones(key, deg);
  const byPc = new Map<number, ChordTone>(tones.map((t) => [t.pc, t]));
  const notesIn = ([lo, hi]: readonly [number, number]): number[] => {
    const out: number[] = [];
    for (let m = lo; m <= hi; m++) {
      if (byPc.has(m % 12)) out.push(m);
    }
    return out;
  };

  const out: CandidateVoicing[] = [];
  const rootPc = tones[0]!.pc;
  const tenors = notesIn(VOICE_RANGE.t);
  const altos = notesIn(VOICE_RANGE.a);
  const sopranos = notesIn(VOICE_RANGE.s);

  for (let b = VOICE_RANGE.b[0]; b <= VOICE_RANGE.b[1]; b++) {
    if (b % 12 !== rootPc) continue;
    for (const t of tenors) {
      if (t <= b || t - b > 19) continue;
      for (const a of altos) {
        if (a <= t || a - t > 12) continue;
        for (const s of sopranos) {
          if (s <= a || s - a > 12) continue;
          const v: readonly [number, number, number, number] = [b, t, a, s];
          const tB = byPc.get(b % 12)!;
          const tT = byPc.get(t % 12)!;
          const tA = byPc.get(a % 12)!;
          const tS = byPc.get(s % 12)!;
          const cnt = [0, 0, 0];
          cnt[tB.role]!++;
          cnt[tT.role]!++;
          cnt[tA.role]!++;
          cnt[tS.role]!++;
          if (!cnt[1]) continue;
          let cost = 0;
          if (!cnt[2]) {
            if (!(isFinal && cnt[0] === 3)) continue;
            cost += 2;
          }
          if (deg === 4 && cnt[1]! > 1) continue;
          if (cnt[1]! > 1) cost += deg === 5 ? 0.5 : 5;
          if (cnt[2]! > 1) cost += 1.5;
          if (s > 77) cost += 3;
          if (s < 62) cost += 2;
          if (t - b > 15) cost += 1;
          out.push({
            v,
            d: [tB.degree, tT.degree, tA.degree, tS.degree],
            cost,
          });
        }
      }
    }
  }
  return out;
}

const PERFECT_INTERVALS = new Set([0, 7]);

function transitionCost(
  kPrev: KeySignature,
  kNext: KeySignature,
  p: CandidateVoicing,
  w: CandidateVoicing,
  prevDeg: number,
  nextDeg: number,
): number {
  let c = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const i1 = (p.v[j]! - p.v[i]!) % 12;
      const i2 = (w.v[j]! - w.v[i]!) % 12;
      const mi = w.v[i]! - p.v[i]!;
      const mj = w.v[j]! - p.v[j]!;
      if (mi !== 0 && mj !== 0 && i1 === i2 && PERFECT_INTERVALS.has(i2)) return 1e6;
    }
  }

  const mb = w.v[0] - p.v[0];
  const ms = w.v[3] - p.v[3];
  if (mb * ms > 0 && PERFECT_INTERVALS.has((w.v[3] - w.v[0]) % 12) && Math.abs(ms) > 2) {
    c += 25;
  }

  for (let i = 0; i < 3; i++) {
    if (w.v[i]! >= p.v[i + 1]! || w.v[i + 1]! <= p.v[i]!) c += 12;
  }

  for (const i of [1, 2] as const) {
    const m = Math.abs(w.v[i] - p.v[i]);
    c += m;
    if (m > 5) c += 6;
  }

  const sm = Math.abs(ms);
  c += sm === 0 ? 5 : sm <= 2 ? 0 : sm <= 4 ? 2 : sm <= 7 ? 6 : 30;
  if (sm === 6) c += 40;

  const bm = Math.abs(mb);
  if (bm > 7) c += 3;
  if (bm > 12) c += 40;

  if (kPrev === kNext && prevDeg === 4 && (nextDeg === 0 || nextDeg === 5)) {
    const lt = (keyTonicPc(kNext) + 11) % 12;
    for (let i = 1; i < 4; i++) {
      if (p.v[i]! % 12 === lt && w.v[i]! - p.v[i]! !== 1) {
        c += i === 3 ? 60 : 8;
      }
    }
  }

  const minorKeys = kPrev.id === kNext.id ? [kPrev] : [kPrev, kNext];
  for (const key of minorKeys) {
    if (key.mode !== 'minor') continue;
    const tonicPc = keyTonicPc(key);
    const b6 = (tonicPc + 8) % 12;
    const lt = (tonicPc + 11) % 12;
    for (let i = 0; i < 4; i++) {
      const a = p.v[i]! % 12;
      const b = w.v[i]! % 12;
      if (Math.abs(w.v[i]! - p.v[i]!) === 3 && ((a === b6 && b === lt) || (a === lt && b === b6))) {
        return 1e6;
      }
    }
  }

  return c;
}

function voiceProgression(
  key: KeySignature,
  prog: RawProgression,
  cadence: CadenceId,
  rng: () => number,
): { voicing: CandidateVoicing[]; cost: number } | null {
  const n = prog.chords.length;
  const keyAt = (i: number) => (prog.keys ? prog.keys[i]! : key);
  const cands = prog.chords.map((deg, i) => {
    const list = candidateVoicings(keyAt(i), deg, i === n - 1);
    return list.map((x) => {
      let extra = rng() * 3;
      if (i === n - 1) {
        const sd = x.d[3];
        if (cadence === 'perfect' || cadence === 'plagal') {
          extra += sd === 0 ? 0 : sd === 2 ? 3 : 8;
        }
        if (cadence === 'interrupted') {
          extra += sd === 0 ? 0 : 3;
        }
      }
      if (i === 0 && x.d[3] === 1) extra += 6;
      return { ...x, cost: x.cost + extra };
    });
  });

  if (cands.some((list) => list.length === 0)) return null;

  let prev = cands[0]!.map((x) => ({ total: x.cost, back: -1 }));
  const backs = [prev];

  for (let i = 1; i < n; i++) {
    const cur = cands[i]!.map((w) => {
      let best = Infinity;
      let arg = -1;
      const prevList = cands[i - 1]!;
      for (let k = 0; k < prevList.length; k++) {
        if (prev[k]!.total >= 1e6) continue;
        const t =
          prev[k]!.total +
          transitionCost(
            keyAt(i - 1),
            keyAt(i),
            prevList[k]!,
            w,
            prog.chords[i - 1]!,
            prog.chords[i]!,
          );
        if (t < best) {
          best = t;
          arg = k;
        }
      }
      return { total: best + w.cost, back: arg };
    });
    backs.push(cur);
    prev = cur;
  }

  let bestIdx = 0;
  for (let i = 1; i < prev.length; i++) {
    if (prev[i]!.total < prev[bestIdx]!.total) bestIdx = i;
  }
  const total = prev[bestIdx]!.total;
  if (!Number.isFinite(total) || total >= 1e6) return null;

  const chosen: CandidateVoicing[] = [];
  let k = bestIdx;
  for (let i = n - 1; i >= 0; i--) {
    chosen.unshift(cands[i]![k]!);
    k = backs[i]![k]!.back;
  }
  return { voicing: chosen, cost: total };
}

function spellDegreePitch(key: KeySignature, degree: number, midi: number): SpelledPitch {
  const li = (keyTonicLetterIndex(key) + degree) % 7;
  const letter = LETTERS[li]!;
  const naturalPc = LETTER_PC[letter];
  const rawAlter = (((midi % 12) - naturalPc + 18) % 12) - 6;
  const accidental = Math.max(-2, Math.min(2, rawAlter)) as Accidental;
  const octave = Math.round((midi - naturalPc - accidental) / 12) - 1;
  return { letter, accidental, octave };
}

function phrasePenalty(prog: RawProgression, voicing: readonly CandidateVoicing[]): number {
  const sop = voicing.map((x) => x.v[3]);
  let p = 0;
  for (let i = 1; i < sop.length; i++) {
    if (sop[i] === sop[i - 1]) p += 6;
  }
  for (let i = 2; i < sop.length; i++) {
    if (sop[i] === sop[i - 2] && sop[i] !== sop[i - 1]) p += 3;
  }
  const distinct = new Set(sop).size;
  if (distinct < 4) p += (4 - distinct) * 15;
  const range = Math.max(...sop) - Math.min(...sop);
  if (range < 5) p += 12;
  if (range > 12) p += 12;
  const top = Math.max(...sop);
  if (sop.filter((x) => x === top).length > 2) p += 4;
  const bigrams = new Map<string, number>();
  for (let i = 1; i < prog.chords.length; i++) {
    const key = `${prog.chords[i - 1]}-${prog.chords[i]}`;
    bigrams.set(key, (bigrams.get(key) ?? 0) + 1);
  }
  for (const count of bigrams.values()) {
    if (count > 1) p += (count - 1) * 8;
  }
  return p;
}

export function generateCadenceQuestion(options: {
  cadenceId?: CadenceId;
  modeFilter?: 'both' | KeyMode;
  harder?: boolean;
  forceModulate?: boolean;
  rng?: () => number;
}): CadenceQuestion {
  const rng = options.rng ?? Math.random;
  const modeFilter = options.modeFilter ?? 'both';
  const harder = options.harder ?? false;

  for (let tries = 0; tries < 50; tries++) {
    const mode: KeyMode =
      modeFilter === 'both' ? pickRandom(['major', 'minor'] as const, rng) : modeFilter;
    const key = pickRandom(mode === 'major' ? CADENCE_MAJOR_KEYS : CADENCE_MINOR_KEYS, rng);

    let mod: ModulationSpec | null = null;
    let endKey: KeySignature = key;
    const canModulate = !options.cadenceId || options.cadenceId === 'perfect';
    const wantMod =
      options.forceModulate !== undefined
        ? options.forceModulate
        : harder && canModulate && rng() < 0.5;

    if (wantMod) {
      const modOptions = MODULATIONS[mode]
        .map((m) => ({ m, k: targetKeyForModulation(key, m) }))
        .filter((o): o is { m: ModulationSpec; k: KeySignature } => o.k !== null);
      if (modOptions.length === 0) continue;
      const chosen = pickRandom(modOptions, rng);
      mod = chosen.m;
      endKey = chosen.k;
    }

    const cadenceId: CadenceId = mod
      ? 'perfect'
      : (options.cadenceId ?? pickRandom(CADENCE_SPECS, rng).id);
    const cadence = CADENCE_SPECS.find((c) => c.id === cadenceId)!;

    let best: {
      prog: RawProgression;
      res: { voicing: CandidateVoicing[]; cost: number };
      score: number;
    } | null = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      const prog = mod
        ? makeModulation(key, mod, endKey, rng)
        : makeProgression(key, cadenceId, rng);
      if (!prog) continue;
      const res = voiceProgression(key, prog, cadenceId, rng);
      if (!res) continue;
      const score = res.cost + phrasePenalty(prog, res.voicing);
      if (!best || score < best.score) {
        best = { prog, res, score };
      }
    }
    if (!best) continue;

    const { prog, res } = best;
    let beat = 0;
    const chords: CadenceChord[] = prog.chords.map((deg, i) => {
      const k = prog.keys ? prog.keys[i]! : key;
      const voiced = res.voicing[i]!;
      const chord: CadenceChord = {
        degree: deg,
        key: k,
        numeral: ROMAN[k.mode][deg]!,
        beats: prog.beats[i]!,
        startBeat: beat,
        pivot: prog.pivot === i,
        voices: voiced.v,
        soprano: spellDegreePitch(k, voiced.d[3], voiced.v[3]),
      };
      beat += prog.beats[i]!;
      return chord;
    });

    const n = chords.length;
    const cadenceRomans = `${chords[n - 2]!.numeral}–${chords[n - 1]!.numeral}`;

    let pivotSummary: string | null = null;
    if (mod) {
      const pivotChord = chords.find((c) => c.pivot);
      if (pivotChord) {
        const homeEntry = Object.entries(mod.pivots).find(([, nd]) => nd === pivotChord.degree);
        if (homeEntry) {
          const homeDeg = Number(homeEntry[0]);
          pivotSummary = `pivot chord: ${ROMAN[key.mode][homeDeg]} in ${key.name} = ${pivotChord.numeral} in ${endKey.name}`;
        }
      }
    }

    return {
      cadence,
      key,
      endKey,
      modulates: Boolean(mod),
      modulationTarget: mod ? mod.to : null,
      chords,
      cadenceRomans,
      pivotSummary,
    };
  }

  throw new Error('Failed to generate cadence progression');
}
