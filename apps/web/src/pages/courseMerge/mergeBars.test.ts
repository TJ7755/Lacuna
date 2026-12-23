import { expect, it } from 'vitest';
import { joinedBars, pileCards } from './mergeBars';

const cards = (name: string, count: number) =>
  pileCards(Array.from({ length: count }, (_, index) => `${name}${index}`));

it('draws every card once, met ones first', () => {
  expect(
    pileCards(
      ['a', 'b', 'c'],
      [
        { cardId: 'c', recall: 0.9, state: 'due' },
        { cardId: 'gone', recall: 1, state: 'rest' },
      ],
    ).map((card) => card.id),
  ).toEqual(['c', 'a', 'b']);
});

it('keeps the joined bars as the changes under review', () => {
  const piles = [{ id: 'other', cards: cards('b', 3) }];
  const before = joinedBars(cards('a', 2), piles);
  const after = joinedBars(cards('a', 2), piles, ['included', 'skipped']);
  expect(after.map((bar) => bar.id)).toEqual(before.slice(0, 4).map((bar) => bar.id));
  expect(after.at(-2)?.state).toBe('done');
  expect(after.at(-1)!.height).toBeLessThan(after.at(-2)!.height);
});

it('stays drawable for very large courses without losing a small one', () => {
  const bars = joinedBars(cards('a', 5000), [
    { id: 'large', cards: cards('b', 4000) },
    { id: 'small', cards: cards('c', 2) },
  ]);
  expect(bars.length).toBeLessThan(270);
  expect(bars.some((bar) => bar.id === 'c0')).toBe(true);
});
