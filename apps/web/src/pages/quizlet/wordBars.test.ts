import { expect, it } from 'vitest';
import { cutWord, runsOf } from './wordBars';

/** A letter as columns of filled stretches, from rows of text. */
const columns = (rows: string[]) =>
  Array.from({ length: rows[0]!.length }, (_, x) =>
    runsOf((y) => (rows[y]![x] === '#' ? 255 : 0), rows.length),
  );

it('spells any letter with exactly the bars it is given', () => {
  const stem = Array.from({ length: 40 }, (_, y) =>
    y < 8 ? '#'.repeat(30) : '#'.repeat(8) + ' '.repeat(22),
  );
  for (const count of [6, 40, 120]) expect(cutWord(columns(stem), count, 'x')).toHaveLength(count);
});

it('leaves no hole where a stroke changes shape, and none across a real gap', () => {
  // The middle column is a sliver of its own shape, too thin to be a bar.
  const rows = Array.from(
    { length: 60 },
    (_, y) =>
      [y < 60, y >= 20, y >= 40]
        .map((on, i) => (on ? '#' : ' ').repeat(i === 1 ? 1 : 10))
        .join('') +
      '          ' +
      '#'.repeat(10),
  );
  const bars = cutWord(columns(rows), 12, 'x').sort((a, b) => a.x - b.x),
    right = (x: number) => Math.max(...bars.filter((b) => b.x <= x).map((b) => b.x + b.w));
  expect(right(9)).toBeGreaterThanOrEqual(11);
  expect(right(20)).toBeLessThan(23);
});
