import { describe, expect, it } from 'vitest';
import { formatPitch, midiOf, staffStep, transposeSpelled } from './pitch';
import { ALL_KEYS, describeFifths, scalePitches } from './keys';
import {
  EAR_INTERVAL_SPECS,
  INTERVAL_SPECS,
  earIntervalsForDifficulty,
  generateIntervalQuestion,
  intervalsForDifficulty,
  isValidIntervalQuality,
} from './intervals';
import { CHORD_QUALITIES, formatRomanNumeral, generateChordQuestion } from './chords';
import { CADENCE_SPECS, generateCadenceQuestion } from './cadences';
import {
  TRANSPOSING_INSTRUMENTS,
  evaluateTranspositionAnswer,
  generateTranspositionQuestion,
  printPartNotes,
} from './transposition';
import {
  markAnswer,
  readEntries,
  initialEntries,
  playback,
  generateDictationQuestion,
} from './dictation';
import { generateNoteReadingQuestion, noteReadingMistakeHint, pitchClassOf } from './noteReading';

describe('music theory engines', () => {
  it('gives each audible interval one equal slice of the pool across the reference register', () => {
    for (const harder of [false, true]) {
      const pool = earIntervalsForDifficulty(harder);
      pool.forEach((sound, i) => {
        for (let midi = 50; midi <= 61; midi++) {
          const rolls = [(i + 0.5) / pool.length, (midi - 50 + 0.5) / 12];
          const q = generateIntervalQuestion({ harder, byEar: true, rng: () => rolls.shift()! });
          expect(q.earSpec).toEqual(sound);
          expect(Math.abs(q.upper.accidental)).toBeLessThanOrEqual(1);
          expect(midiOf(q.lower)).toBe(midi);
          expect(midiOf(q.upper)).toBe(midi + sound.semitones);
        }
      });
    }
  });
  it('retains the scheduled skill and renders every ear interval without double accidentals', () => {
    for (const spec of INTERVAL_SPECS) {
      for (let i = 0; i < 12; i++) {
        const q = generateIntervalQuestion({
          spec,
          byEar: true,
          harder: true,
          rng: () => (i + 0.5) / 12,
        });
        expect(q.spec.id).toBe(spec.id);
        expect(midiOf(q.upper) - midiOf(q.lower)).toBe(spec.semitones);
        expect(Math.abs(q.upper.accidental)).toBeLessThanOrEqual(1);
      }
    }
  });
  it('plays each chord inversion above roots from D3 to B3', () => {
    for (const quality of CHORD_QUALITIES) {
      const count = quality.intervals.length;
      for (let inv = 0; inv < count; inv++) {
        for (let midi = 50; midi <= 59; midi++) {
          const rolls = [(inv + 0.5) / count, (midi - 50 + 0.5) / 10];
          const q = generateChordQuestion({
            kind: 'ear',
            scope: 'both',
            quality,
            rng: () => rolls.shift()!,
          });
          expect(q.pitches.every((p) => Math.abs(p.accidental) <= 1)).toBe(true);
          const notes = quality.intervals.map(([, steps]) => midi + steps);
          expect(q.midis).toEqual([...notes.slice(inv), ...notes.slice(0, inv).map((n) => n + 12)]);
        }
      }
    }
  });

  it('computes exact spelled transposition and MIDI values', () => {
    const c4 = { letter: 'C' as const, accidental: 0 as const, octave: 4 };
    expect(midiOf(c4)).toBe(60);
    expect(staffStep(c4, 'treble')).toBe(-2); // middle C ledger line below E4
    expect(staffStep(c4, 'alto')).toBe(4); // middle line of alto clef

    // Concert C4 -> Written D4 for Bb Clarinet (+1 diatonic, +2 semitones)
    const writtenBb = transposeSpelled(c4, 1, 2);
    expect(formatPitch(writtenBb, true)).toBe('D4');

    // Concert F#4 -> Written G#4 for Bb Clarinet
    const fs4 = { letter: 'F' as const, accidental: 1 as const, octave: 4 };
    expect(formatPitch(transposeSpelled(fs4, 1, 2), true)).toBe('G♯4');

    // Concert C4 -> Written G4 for French Horn in F (+4 diatonic, +7 semitones)
    expect(formatPitch(transposeSpelled(c4, 4, 7), true)).toBe('G4');
  });

  it('covers all 30 major and minor key signatures', () => {
    expect(ALL_KEYS).toHaveLength(30);
    const ebMajor = ALL_KEYS.find((k) => k.id === 'key:Eb-major')!;
    expect(describeFifths(ebMajor.fifths)).toBe('3 flats');
    const scale = scalePitches(ebMajor, 4).map((p) => formatPitch(p));
    expect(scale).toEqual(['E♭', 'F', 'G', 'A♭', 'B♭', 'C', 'D']);
  });

  it('generates exact intervals matching the requested semitone span across standard and harder pools', () => {
    expect(intervalsForDifficulty(false)).toHaveLength(13);
    expect(INTERVAL_SPECS).toHaveLength(23);
    expect(earIntervalsForDifficulty(false)).toHaveLength(12);
    expect(EAR_INTERVAL_SPECS).toHaveLength(16);
    expect(isValidIntervalQuality(5, 'M')).toBe(false);
    expect(isValidIntervalQuality(5, 'P')).toBe(true);
    expect(isValidIntervalQuality(9, 'm')).toBe(true);

    for (const spec of INTERVAL_SPECS) {
      const q = generateIntervalQuestion({ spec, harder: true, requireKeyboardUpper: true });
      expect(midiOf(q.upper) - midiOf(q.lower)).toBe(spec.semitones);
      expect(q.upperAscii).not.toMatch(/^(E#|B#|Cb|Fb)$/);
    }
  });

  it('generates triads, seventh chords, inversions, and Roman numeral questions', () => {
    expect(CHORD_QUALITIES).toHaveLength(9);
    expect(CHORD_QUALITIES.some((q) => q.id === 'hdim7')).toBe(true);
    expect(formatRomanNumeral(6, 'hdim7', 1)).toBe('viiø⁷b');
    expect(formatRomanNumeral(2, 'aug', 0)).toBe('III⁺');

    const triad = generateChordQuestion({ kind: 'quality', scope: 'triads' });
    expect(triad.pitches).toHaveLength(3);
    expect(triad.inversion).toBeLessThanOrEqual(2);
    const seventh = generateChordQuestion({ kind: 'quality', scope: 'sevenths' });
    expect(seventh.pitches).toHaveLength(4);
    expect(seventh.inversion).toBeLessThanOrEqual(3);
    const roman = generateChordQuestion({ kind: 'roman', scope: 'both' });
    expect(roman.key).toBeDefined();
    expect(roman.degree).toBeGreaterThanOrEqual(0);
    expect(roman.degree).toBeLessThanOrEqual(6);
  });

  it('generates 4-bar SATB cadences and modulating Harder phrases', () => {
    for (const cad of CADENCE_SPECS) {
      const q = generateCadenceQuestion({ cadenceId: cad.id, harder: false });
      const totalBeats = q.chords.reduce((sum, c) => sum + c.beats, 0);
      expect(totalBeats).toBe(16);
      expect(q.modulates).toBe(false);
      expect(q.endKey.id).toBe(q.key.id);
      expect(q.chords[q.chords.length - 2]!.beats).toBe(2);
      expect(q.chords[q.chords.length - 1]!.beats).toBe(4);
      for (const chord of q.chords) {
        expect(chord.voices).toHaveLength(4);
        expect(chord.voices[0]).toBeLessThan(chord.voices[1]);
        expect(chord.voices[1]).toBeLessThan(chord.voices[2]);
        expect(chord.voices[2]).toBeLessThan(chord.voices[3]);
      }
    }

    const modQ = generateCadenceQuestion({ harder: true, forceModulate: true });
    expect(modQ.modulates).toBe(true);
    expect(modQ.cadence.id).toBe('perfect');
    expect(modQ.endKey.id).not.toBe(modQ.key.id);
    expect(modQ.chords.some((c) => c.pivot)).toBe(true);
    expect(modQ.pivotSummary).toContain('pivot chord:');
  });

  it('transposes 2-bar melodies across all 7 instruments and grades key sig + notes', () => {
    expect(TRANSPOSING_INSTRUMENTS).toHaveLength(7);
    const tenorSax = TRANSPOSING_INSTRUMENTS.find((i) => i.id === 'tr:bb-tenor-sax')!;
    expect(tenorSax.concertClef).toBe('bass');

    const horn = TRANSPOSING_INSTRUMENTS.find((i) => i.id === 'tr:f-horn')!;
    const q = generateTranspositionQuestion({
      instrument: horn,
      directionMode: 'concert-to-written',
    });
    expect(q.given.notes.length).toBe(q.rhythm.length);
    expect(q.target.notes.length).toBe(q.rhythm.length);
    expect(Math.abs(q.given.fifths)).toBeLessThanOrEqual(5);
    expect(Math.abs(q.target.fifths)).toBeLessThanOrEqual(5);

    const printedTarget = printPartNotes(q.target, q.timeSig, q.rhythm);
    const exact = evaluateTranspositionAnswer(
      q,
      q.target.fifths,
      printedTarget.map((n) => ({ step: n.step, acc: n.acc })),
    );
    expect(exact.ok).toBe(true);
    expect(exact.sigWrong).toBe(false);
    expect(exact.marks.every(Boolean)).toBe(true);

    const wrongSig = evaluateTranspositionAnswer(
      q,
      q.target.fifths === 0 ? 1 : 0,
      printedTarget.map((n) => ({ step: n.step, acc: n.acc })),
    );
    expect(wrongSig.ok).toBe(false);
    expect(wrongSig.sigWrong).toBe(true);

    const octLow = evaluateTranspositionAnswer(
      q,
      q.target.fifths,
      printedTarget.map((n) => ({ step: n.step - 7, acc: n.acc })),
    );
    expect(octLow.ok).toBe(false);
    expect(octLow.summary).toContain('octave too low');
  });

  it('generates a 4-bar dictation phrase with bars 2–3 targeted', () => {
    const q = generateDictationQuestion({ focus: 'both', modeFilter: 'both' });
    expect(q.chords).toHaveLength(q.bpb === 4 ? 8 : 4);
    expect(q.middle.length).toBeGreaterThanOrEqual(4);
    expect(initialEntries(q)).toEqual([]);
    expect(markAnswer(q, readEntries(q, q.middle)).correct).toBe(true);
    expect(playback(q, q.melody, true).every((e) => e.atSec < (2 * q.bpb * 60) / 76)).toBe(true);
  });

  it('marks by onset and keeps the pitch bank independent of rhythm', () => {
    const q = generateDictationQuestion({ focus: 'rhythm', modeFilter: 'major' });
    expect(initialEntries(q)).toEqual([]);
    const notes = readEntries(
      q,
      q.middle.map((n) => ({ dur: n.dur, step: null, acc: '' })),
    );
    expect(notes.map((n) => n.midi)).toEqual(q.middle.map((n) => n.midi));
    expect(markAnswer(q, notes.slice(1)).marked.every((n) => n.mark === 'good')).toBe(true);
    expect(markAnswer(q, notes.slice(1)).correct).toBe(false);
  });

  it('generates Note Reading questions with accidentals, key signatures, and valid spellings', () => {
    let sawAccidental = false;
    let sawKeySig = false;
    let sawNaturalCancel = false;
    const forbidden = new Set(['E♯', 'B♯', 'C♭', 'F♭']);

    for (let i = 0; i < 120; i++) {
      const easy = generateNoteReadingQuestion({ clef: 'treble', harder: false });
      expect(easy.fifths).toBe(0);
      expect(easy.step).toBeGreaterThanOrEqual(-3);
      expect(easy.step).toBeLessThanOrEqual(11);
      expect(forbidden.has(formatPitch(easy.pitch))).toBe(false);
      expect(easy.pitchClass).toBe(pitchClassOf(easy.pitch));
      if (easy.pitch.accidental !== 0) sawAccidental = true;

      const hard = generateNoteReadingQuestion({ clef: 'bass', harder: true });
      expect(Math.abs(hard.fifths)).toBeGreaterThanOrEqual(1);
      expect(Math.abs(hard.fifths)).toBeLessThanOrEqual(5);
      expect(hard.step).toBeGreaterThanOrEqual(-7);
      expect(hard.step).toBeLessThanOrEqual(15);
      expect(forbidden.has(formatPitch(hard.pitch))).toBe(false);
      if (hard.fifths !== 0) sawKeySig = true;
      if (hard.shownAccidental === 'natural') {
        sawNaturalCancel = true;
        expect(noteReadingMistakeHint(hard)).toBe('Natural cancels the key signature');
      }
    }

    expect(sawAccidental).toBe(true);
    expect(sawKeySig).toBe(true);
    expect(sawNaturalCancel).toBe(true);
  });
});
