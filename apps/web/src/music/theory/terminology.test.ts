import { describe, expect, it } from 'vitest';
import { IGCSE_TERMS } from '../curriculum/igcseTerms';
import { markTyped, termOptions } from './terminology';

describe('Terminology', () => {
  it('accepts every term and alias', () => {
    for (const t of IGCSE_TERMS)
      for (const answer of [t.term, ...t.aliases]) expect(markTyped(answer, t)).toBe('right');
  });
  it.each([
    ['Stepwise (conjunct)', 'conjunct', 'right'],
    ['Bridge / middle eight', 'middle-eight', 'right'],
    ['Chorus (effect)', 'effect', 'wrong'],
    ['Maqām', 'maqams', 'right'],
    ['Cross-rhythm', 'crossrhythm', 'right'],
    ['Solo', 'Soli', 'close'],
    ['Solo', 'SiloX', 'wrong'],
    ['Introduction', 'Intraductionz', 'close'],
    ['Riff', '...', 'empty'],
    ['Ban', 'Ben', 'wrong'],
  ])('marks %s entered as %s', (term, input, result) => {
    expect(markTyped(input, { ...IGCSE_TERMS[0]!, term, aliases: [] })).toBe(result);
  });
  it('gives every term four distinct choices without ambiguous pairs', () => {
    for (const answer of IGCSE_TERMS) {
      const options = termOptions(answer);
      expect(options).toContain(answer);
      const names = new Set(options.map((t) => t.term));
      expect(names.size).toBe(4);
      if (names.has('Cadence')) expect(names.has('Perfect cadence')).toBe(false);
      if (names.has('Hook')) expect(names.has('Riff')).toBe(false);
    }
  });
});
