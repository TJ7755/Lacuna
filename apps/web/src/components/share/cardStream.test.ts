import { expect, it } from 'vitest';
import { squareSpots } from './cardStream';

it('reads the dark squares of a code as bars, joining those that touch vertically', () => {
  const root = document.createElement('div');
  root.innerHTML = '<svg viewBox="0 0 4 4"><path d="M 0 0 l 1 0 M 0 1 l 1 0 M 2 3 l 1 0" /></svg>';
  const svg = root.querySelector('svg')!;
  svg.getBoundingClientRect = () => new DOMRect(10, 20, 40, 40);
  if (!svg.viewBox?.baseVal)
    Object.defineProperty(svg, 'viewBox', { value: { baseVal: { width: 4 } } });
  expect(
    squareSpots(root).map(({ rect }) => [rect.left, rect.top, rect.width, rect.height]),
  ).toEqual([
    [10, 20, 10, 20],
    [30, 50, 10, 10],
  ]);
});
