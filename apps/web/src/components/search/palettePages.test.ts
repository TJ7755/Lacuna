import { expect, it } from 'vitest';
import { searchPages } from './palettePages';

const pages = [
  { name: 'Progress', also: 'analytics today' },
  { name: 'Share', also: 'send export' },
  { name: 'Keyboard shortcuts', also: 'keys help' },
  { name: 'Help', also: 'support' },
];
const names = (query: string) => searchPages(query, pages).map((page) => page.name);

it('puts pages whose name matches before those found by another word', () => {
  expect(names('help')).toEqual(['Help', 'Keyboard shortcuts']);
  expect(names('EXPORT')).toEqual(['Share']);
  expect(names('short')).toEqual(['Keyboard shortcuts']);
});

it('waits for a second letter, so cards are not buried', () => {
  expect(names('s')).toEqual([]);
});
