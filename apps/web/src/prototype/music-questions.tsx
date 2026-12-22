// PROTOTYPE, throwaway. Turns any music skill into a question. The theory, the notation and the sounds are Lacuna's own.
import { clipPlayer } from '../music/audio/clipPlayer';
import { pianoSynth } from '../music/audio/pianoSynth';
import { INSTRUMENT_ENTRIES } from '../music/curriculum/instruments';
import { IGCSE_TERMS } from '../music/curriculum/igcseTerms';
import type { StaveEvent } from '../music/notation/Stave';
import {
  MUSIC_MODULES,
  MUSIC_SKILLS,
  MUSIC_SKILLS_BY_ID,
  type MusicModuleId,
} from '../music/store/musicCourse';
import { CADENCE_SPECS, generateCadenceQuestion, type CadenceId } from '../music/theory/cadences';
import {
  CHORD_QUALITIES,
  chordSummary,
  formatRomanNumeral,
  generateChordQuestion,
  qualitiesForScope,
} from '../music/theory/chords';
import {
  beatSeconds,
  generateDictationQuestion,
  playback,
  type DictationFocus,
  type DictationQuestion,
} from '../music/theory/dictation';
import {
  EAR_INTERVAL_SPECS,
  INTERVAL_SPECS,
  generateIntervalQuestion,
} from '../music/theory/intervals';
import { ALL_KEYS, describeFifths } from '../music/theory/keys';
import { generateNoteReadingQuestion, noteReadingMistakeHint } from '../music/theory/noteReading';
import { formatPitch, midiOf, pickRandom, shuffle, type ClefId } from '../music/theory/pitch';
import { termOptions } from '../music/theory/terminology';
import {
  TRANSPOSING_INSTRUMENTS,
  generateTranspositionQuestion,
  transpositionPlaybackEvents,
  type TranspositionDirection,
  type TranspositionQuestion,
} from '../music/theory/transposition';

export interface Picture {
  clef: ClefId;
  fifths?: number;
  events: StaveEvent[];
  label: string;
}
export interface Question {
  n: number;
  skill: string;
  mod: MusicModuleId;
  ask: string;
  answer: string;
  why: string;
  /** What is on the stave, or what appears there once a question heard has been answered. */
  stave?: Picture;
  after?: Picture;
  /** Plays it, and says how many seconds it lasts. */
  play?: () => number;
  heard?: boolean;
  options?: { v: string; text: string }[];
  piano?: 'keys' | 'names';
  names?: Set<string>;
  dictation?: DictationQuestion;
  transpose?: TranspositionQuestion;
}
export const MODULES = MUSIC_MODULES;
export const SKILLS = Object.fromEntries(
  MODULES.map((x) => [x.id, MUSIC_SKILLS.filter((s) => s.moduleId === x.id)]),
) as unknown as Record<MusicModuleId, typeof MUSIC_SKILLS>;
/** Naming takes a minute, listening two, and writing notes down takes five, as they do now. */
export const secondsFor = (id: MusicModuleId) =>
  id === 'transposition' || id === 'dictation'
    ? 300
    : ['chords', 'terms', 'orchestral', 'world'].includes(id)
      ? 120
      : 60;

const SPLIT = new Set([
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
]);
const plain = (list: string[]) => list.map((v) => ({ v, text: v }));
const chord = (midis: readonly number[], sec = 1.6) => {
  pianoSynth.stopAll();
  pianoSynth.playChord([...midis], sec);
  return sec;
};
const pair = (a: number, b: number) => {
  pianoSynth.stopAll();
  pianoSynth.playSequence([
    { midis: [a], atSec: 0, durationSec: 0.8 },
    { midis: [b], atSec: 0.8, durationSec: 1.2 },
  ]);
  return 2;
};
export const hush = () => {
  pianoSynth.stopAll();
  clipPlayer.stop();
};
export const strike = (midi: number) => {
  pianoSynth.stopAll();
  pianoSynth.playNote(midi, 0.6);
};
let made = 0;

export function ask(skill: string): Question {
  const spec = MUSIC_SKILLS_BY_ID.get(skill)!,
    mod = spec.moduleId,
    base = { n: ++made, skill, mod },
    flip = Math.random();
  if (mod === 'note-reading') {
    const [, clef, band] = skill.split(':') as [string, ClefId, 'staff' | 'low' | 'high'],
      q = generateNoteReadingQuestion({ clef, band, harder: flip < 0.35 });
    return {
      ...base,
      ask: 'Name this note',
      piano: 'keys',
      answer: String(q.pitchClass),
      why: noteReadingMistakeHint(q) ?? `It’s ${formatPitch(q.pitch)}`,
      stave: {
        clef,
        fifths: q.fifths,
        events: [{ pitches: [q.pitch], beats: 4 }],
        label: `A note in the ${clef} clef`,
      },
      play: () => {
        strike(midiOf(q.pitch));
        return 0.6;
      },
    };
  }
  if (mod === 'key-signatures') {
    const key = ALL_KEYS.find((k) => k.id === skill)!,
      tonic = `${key.tonicLetter}${key.tonicAccidental === 1 ? '#' : key.tonicAccidental === -1 ? 'b' : ''}`,
      clef: ClefId = Math.random() < 0.5 ? 'treble' : 'bass',
      stave = { clef, fifths: key.fifths, events: [], label: 'A key signature' };
    if (flip < 0.35) {
      const near = shuffle(
          [-3, -2, -1, 1, 2, 3].map((d) => key.fifths + d).filter((f) => Math.abs(f) <= 7),
        ).slice(0, 2),
        list = [...new Set([key.fifths, key.fifths ? -key.fifths : 1, ...near])]
          .slice(0, 4)
          .sort((a, b) => a - b);
      return {
        ...base,
        ask: `What does ${key.name} have in its key signature?`,
        options: plain(list.map(describeFifths)),
        answer: describeFifths(key.fifths),
        why: describeFifths(key.fifths),
        after: stave,
      };
    }
    return {
      ...base,
      ask: `Which ${key.mode} key is this?`,
      stave,
      piano: 'names',
      names: new Set(
        ALL_KEYS.filter((k) => k.mode === key.mode).map(
          (k) =>
            `${k.tonicLetter}${k.tonicAccidental === 1 ? '#' : k.tonicAccidental === -1 ? 'b' : ''}`,
        ),
      ),
      answer: tonic,
      why: `${describeFifths(key.fifths)} is ${key.name}`,
    };
  }
  if (mod === 'intervals') {
    const want = INTERVAL_SPECS.find((s) => s.id === skill)!,
      ear = EAR_INTERVAL_SPECS.find((e) => e.skillId === skill),
      harder = want.harderOnly;
    if (flip < 0.3 && ear) {
      const q = generateIntervalQuestion({ spec: want, harder, byEar: true }),
        low = midiOf(q.lower),
        high = midiOf(q.upper),
        rest = [...EAR_INTERVAL_SPECS]
          .filter((e) => e.semitones !== ear.semitones && (harder || !e.harderOnly))
          .sort(
            (a, b) => Math.abs(a.semitones - ear.semitones) - Math.abs(b.semitones - ear.semitones),
          )
          .slice(0, 5);
      return {
        ...base,
        ask: 'Which interval do you hear?',
        heard: true,
        play: () => pair(low, high),
        options: plain([ear, ...rest].sort((a, b) => a.semitones - b.semitones).map((e) => e.name)),
        answer: ear.name,
        why: `${formatPitch(q.lower)} to ${formatPitch(q.upper)} is a ${ear.name.toLowerCase()}`,
        after: {
          clef: q.clef,
          events: [
            { pitches: [q.lower], beats: 4 },
            { pitches: [q.upper], beats: 4 },
          ],
          label: ear.name,
        },
      };
    }
    if (flip > 0.72) {
      const q = generateIntervalQuestion({ spec: want, harder, requireKeyboardUpper: true });
      if (SPLIT.has(q.upperAscii))
        return {
          ...base,
          ask: `Which note is a ${want.name.toLowerCase()} above this?`,
          piano: 'names',
          names: SPLIT,
          stave: {
            clef: q.clef,
            events: [{ pitches: [q.lower], beats: 4 }],
            label: 'The lower note',
          },
          answer: q.upperAscii,
          why: `${formatPitch(q.lower)} up to ${formatPitch(q.upper)}`,
          after: {
            clef: q.clef,
            events: [
              { pitches: [q.lower], beats: 4 },
              { pitches: [q.upper], beats: 4 },
            ],
            label: want.name,
          },
          play: () => pair(midiOf(q.lower), midiOf(q.upper)),
        };
    }
    const q = generateIntervalQuestion({ spec: want, harder }),
      rest = INTERVAL_SPECS.filter((s) => s.id !== want.id && (harder || !s.harderOnly))
        .sort(
          (a, b) =>
            Math.abs(a.number - want.number) - Math.abs(b.number - want.number) ||
            Math.abs(a.semitones - want.semitones) - Math.abs(b.semitones - want.semitones),
        )
        .slice(0, 5);
    return {
      ...base,
      ask: 'Name this interval',
      stave: {
        clef: q.clef,
        events: q.melodic
          ? [
              { pitches: [q.lower], beats: 4 },
              { pitches: [q.upper], beats: 4 },
            ]
          : [{ pitches: [q.lower, q.upper], beats: 4 }],
        label: 'Two notes',
      },
      options: plain(
        [want, ...rest]
          .sort((a, b) => a.number - b.number || a.semitones - b.semitones)
          .map((s) => s.name),
      ),
      answer: want.name,
      why: `${formatPitch(q.lower)} to ${formatPitch(q.upper)} is a ${want.name.toLowerCase()}`,
      play: () =>
        q.melodic
          ? pair(midiOf(q.lower), midiOf(q.upper))
          : chord([midiOf(q.lower), midiOf(q.upper)]),
    };
  }
  if (mod === 'chords') {
    const quality = CHORD_QUALITIES.find((c) => c.skillId === skill)!,
      scope = quality.isSeventh ? 'sevenths' : 'triads';
    if (flip < 0.25)
      for (let i = 0; i < 60; i++) {
        const q = generateChordQuestion({ kind: 'roman', scope });
        if (q.quality.skillId !== skill || !q.key) continue;
        const name = (d: number) => {
          const x = Array.from({ length: 40 }, () =>
            generateChordQuestion({ kind: 'roman', scope }),
          ).find((c) => c.key!.mode === q.key!.mode && c.degree === d);
          return x ? formatRomanNumeral(d, x.quality.id, q.inversion) : undefined;
        };
        const answer = formatRomanNumeral(q.degree!, quality.id, q.inversion),
          others = shuffle([0, 1, 2, 3, 4, 5, 6].filter((d) => d !== q.degree))
            .map((d) => ({ d, t: name(d) }))
            .filter((x): x is { d: number; t: string } => !!x.t && x.t !== answer)
            .slice(0, 3);
        if (others.length === 3)
          return {
            ...base,
            ask: `Which chord is this in ${q.key.name}?`,
            stave: {
              clef: q.clef,
              fifths: q.key.fifths,
              events: [{ pitches: q.pitches, beats: 4 }],
              label: `A chord in ${q.key.name}`,
            },
            options: plain(
              [{ d: q.degree!, t: answer }, ...others].sort((a, b) => a.d - b.d).map((x) => x.t),
            ),
            answer,
            why: chordSummary(q),
            play: () => chord(q.midis),
          };
      }
    const ear = flip > 0.65,
      q = generateChordQuestion({ kind: ear ? 'ear' : 'quality', scope, quality }),
      stave = {
        clef: q.clef,
        events: [{ pitches: q.pitches, beats: 4 as const }],
        label: 'A chord',
      };
    return {
      ...base,
      ask: ear ? 'What kind of chord do you hear?' : 'What kind of chord is this?',
      heard: ear,
      ...(ear ? { after: stave } : { stave }),
      play: () => chord(q.midis),
      options: plain(qualitiesForScope(scope).map((c) => c.label)),
      answer: quality.label,
      why: chordSummary({ ...q, kind: 'quality' }),
    };
  }
  if (mod === 'cadences') {
    const [, id, mode] = skill.split(':') as [string, CadenceId, 'major' | 'minor'],
      q = generateCadenceQuestion({ cadenceId: id, modeFilter: mode, harder: false }),
      beat = 0.62,
      last = q.chords.at(-1)!;
    const play = () => {
      pianoSynth.stopAll();
      pianoSynth.playSequence(
        q.chords.flatMap((c) =>
          c.voices.map((v, i) => ({
            midis: [v],
            atSec: c.startBeat * beat,
            durationSec: c.beats * beat * 0.96,
            gain: i === 3 ? 0.21 : 0.2,
          })),
        ),
      );
      return (last.startBeat + last.beats) * beat;
    };
    return {
      ...base,
      ask: 'Which cadence ends this phrase?',
      heard: true,
      play,
      options: plain(CADENCE_SPECS.map((c) => c.label)),
      answer: q.cadence.label,
      why: `${q.cadenceRomans} in ${q.key.name}`,
      after: {
        clef: 'treble',
        fifths: q.key.fifths,
        events: q.chords
          .slice(-4)
          .map((c) => ({ pitches: [c.soprano], beats: c.beats, label: c.numeral })),
        label: 'The top line, with its chords',
      },
    };
  }
  if (mod === 'terms') {
    const term = IGCSE_TERMS.find((t) => t.id === skill)!;
    return {
      ...base,
      ask: term.definition,
      options: plain(termOptions(term).map((t) => t.term)),
      answer: term.term,
      why: term.topic.replace(/^AoS \d+ /, ''),
    };
  }
  if (mod === 'orchestral' || mod === 'world') {
    const one = INSTRUMENT_ENTRIES.find((x) => x.id === skill)!,
      clip = pickRandom(one.clips),
      others = shuffle(INSTRUMENT_ENTRIES.filter((x) => x.category === mod && x.id !== skill))
        .sort((a, b) => Number(b.family === one.family) - Number(a.family === one.family))
        .slice(0, 3);
    return {
      ...base,
      ask: 'Which instrument is this?',
      heard: true,
      play: () => {
        clipPlayer.play(clip.url, () => undefined);
        return clip.durationSec;
      },
      options: plain(shuffle([one, ...others]).map((x) => x.name)),
      answer: one.name,
      why: one.family,
    };
  }
  if (mod === 'dictation') {
    const [, focus, mode] = skill.split(':') as [string, DictationFocus, 'major' | 'minor'],
      q = generateDictationQuestion({ focus, modeFilter: mode });
    return {
      ...base,
      ask: {
        notes: 'Write the notes missing from the middle',
        rhythm: 'Write the rhythm missing from the middle',
        both: 'Write what’s missing from the middle',
      }[focus],
      heard: true,
      dictation: q,
      answer: '',
      why: '',
      play: () => {
        pianoSynth.stopAll();
        pianoSynth.playSequence(playback(q, q.melody, false));
        return 4 * q.bpb * beatSeconds;
      },
    };
  }
  const cut = skill.lastIndexOf(':'),
    instrument = TRANSPOSING_INSTRUMENTS.find((x) => x.id === skill.slice(0, cut))!,
    called = instrument.name.replace(/^[AT](?=[a-z])|^C(?=[a-z])/, (c) => c.toLowerCase()),
    direction = skill.slice(cut + 1) as TranspositionDirection,
    q = generateTranspositionQuestion({ instrument, directionMode: direction }),
    events = transpositionPlaybackEvents(q);
  return {
    ...base,
    ask:
      direction === 'concert-to-written'
        ? `Write this out for the ${called}`
        : `Write what the ${called} sounds`,
    transpose: q,
    answer: '',
    why: '',
    play: () => {
      pianoSynth.stopAll();
      pianoSynth.playSequence(events);
      const end = events.at(-1)!;
      return end.atSec + end.durationSec;
    },
  };
}
