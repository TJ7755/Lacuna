import { describe, expect, it } from 'vitest';
import { pickJevEvidence, splitJevEvidence } from './evidence';

const words = (answer: string) =>
  splitJevEvidence(answer).map(({ start, end }) => answer.slice(start, end));

describe('splitting an answer into evidence', () => {
  it.each([
    [
      'Savings lost value, which hit pensioners. Bread cost 1.5 billion marks!',
      ['Savings lost value', 'which hit pensioners', 'Bread cost 1.5 billion marks'],
    ],
    [
      '1\\. **Muslims pray only to Allah**, because he is one.\n\n- They avoid images',
      ['Muslims pray only to Allah', 'because he is one', 'They avoid images'],
    ],
    [
      'It affects food, e.g. halal meat, and money',
      ['It affects food, e.g. halal meat', 'and money'],
    ],
    ['it denatures. the site changes shape', ['it denatures', 'the site changes shape']],
    [
      'He has "no spur, but only ambition. Alas", so he falls. She says “stop.” He does',
      ['He has "no spur, but only ambition. Alas"', 'so he falls', 'She says “stop.”', 'He does'],
    ],
    ["It doesn't. J. B. Priestley can’t. End", ["It doesn't", 'J. B. Priestley can’t', 'End']],
    ['1945', ['1945']],
    [' \n**\n...', []],
  ])('splits %j', (answer, expected) => {
    expect(words(answer)).toEqual(expected);
  });
});

describe('picking evidence', () => {
  const pieces = splitJevEvidence('One. Two. Three. Four. Five.');
  const at = (...indices: number[]) => indices.map((index) => pieces[index]);
  it.each([
    ['one clear piece', [0.02, 0.9, 0.04, 0.02, 0.02], 1, at(1)],
    ['two pieces that share the mark, in reading order', [0.4, 0.05, 0.5, 0.03, 0.02], 1, at(0, 2)],
    ['a likely second piece beside a clear first', [0.76, 0.24, 0, 0, 0], 1, at(0, 1)],
    ['nothing when the choice is spread out', [0.3, 0.25, 0.2, 0.15, 0.1], 1, []],
    ['nothing when a second piece would be a guess', [0.6, 0.15, 0.15, 0.05, 0.05], 2, []],
    ['three pieces when several marks are available', [0.3, 0.3, 0.3, 0.05, 0.05], 3, at(0, 1, 2)],
  ])('shows %s', (_name, probabilities, maxMarks, expected) => {
    expect(pickJevEvidence(pieces, probabilities, maxMarks)).toEqual(expected);
  });
});
