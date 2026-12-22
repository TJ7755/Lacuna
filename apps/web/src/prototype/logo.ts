// PROTOTYPE, throwaway. The Lacuna logo as a hundred upright slices. The curves are `LacunaIcon`'s own, on its 512 square.
import type { Bar, Lay } from './flight';
import { DOT } from './ways';

type P = [number, number];
const N = 100,
  HALF = 18.5,
  LIME = '#d5ff3d',
  DIM = 'color-mix(in srgb, #d5ff3d 55%, #0a0a0b)';
const curve = (a: P, b: P, c: P, d: P) =>
  Array.from({ length: 241 }, (_, i): P => {
    const t = i / 240,
      s = 1 - t,
      at = (k: 0 | 1) =>
        s ** 3 * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t ** 3 * d[k];
    return [at(0), at(1)];
  });
/** Where an upright line at `x` enters and leaves a round-ended stroke of radius `r`. */
const cross = (line: P[], r: number, x: number) =>
  line.reduce<P>(
    ([top, foot], [cx, cy]) => {
      const d = r * r - (x - cx) ** 2;
      if (d < 0) return [top, foot];
      const up = Math.sqrt(d);
      return [Math.min(top, cy - up), Math.max(foot, cy + up)];
    },
    [Infinity, -Infinity],
  );
/** Thinner slices towards both ends, where the stroke is round. Each reaches a pixel under the next, so no gap shows. */
const slices = (line: P[], r: number, n: number, tone: string, under: number) => {
  const from = line[0]![0] - r + 0.01,
    to = line.at(-1)![0] + r - 0.01,
    at = (i: number) => from + ((to - from) * (1 - Math.cos((Math.PI * i) / n))) / 2;
  return Array.from({ length: n }, (_, i) => {
    const x = at(i),
      end = Math.min(to, at(i + 1) + under);
    return { x, end, left: cross(line, r, x), right: cross(line, r, end), tone };
  });
};
const FIRST = Math.round(DOT[0] * N),
  LAST = Math.round(DOT[1] * N);
const ONE = curve([93, 121], [140, 289], [177, 344], [233, 372]),
  TWO = curve([270, 205], [307, 307], [354, 354], [419, 382]);
const parts = (under: number) => [
  ...slices(ONE, HALF, FIRST, LIME, under),
  ...slices([[256, 140]], 28, LAST - FIRST, LIME, under),
  ...slices(TWO, HALF, N - LAST, DIM, under),
];

export const LOGO: Lay = (w) =>
  parts(512 / w).map(({ x, end, left, right, tone }): Bar => {
    const k = w / 512,
      top = (left[0] + right[0]) / 2,
      foot = (left[1] + right[1]) / 2;
    return {
      x: x * k,
      y: top * k,
      w: (end - x) * k,
      h: (foot - top) * k,
      tone,
      cut: [(left[0] - top) * k, (right[0] - top) * k, (left[1] - foot) * k, (right[1] - foot) * k],
    };
  });
