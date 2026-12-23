// A word spelled out in upright bars, traced from the page's own typeface.
import type { Bar, Lay } from '../../components/landing/flight';

type Run = [top: number, foot: number];

/** The filled stretches of one column of pixels. */
export function runsOf(alpha: (y: number) => number, h: number): Run[] {
  const runs: Run[] = [];
  for (let y = 0, from = -1; y <= h; y++) {
    const on = y < h && alpha(y) > 127;
    if (on && from < 0) from = y;
    if (!on && from >= 0) {
      if (y - from > 1) runs.push([from, y]);
      from = -1;
    }
  }
  return runs;
}

/**
 * Cuts a traced word into exactly `count` bars. A bar never crosses the edge of a stroke, so stems stay
 * straight; the spare bars go where the outline curves most.
 */
export function cutWord(cols: Run[][], count: number, tone: string, under = 1): Bar[] {
  const same = (a: Run[], b: Run[]) =>
      a.length === b.length &&
      a.every((r, i) => Math.abs(r[0] - b[i]![0]) < 9 && Math.abs(r[1] - b[i]![1]) < 9),
    parts: { from: number; to: number; n: number; many: number }[] = [];
  cols.forEach((runs, x) => {
    const last = parts.at(-1);
    if (last?.to === x && same(cols[x - 1]!, runs)) last.to = x + 1;
    else if (runs.length) parts.push({ from: x, to: x + 1, n: 1, many: runs.length });
  });
  const kept = parts.filter((p) => p.to - p.from > 1);
  let used = kept.reduce((n, p) => n + p.many, 0);
  const bend = (p: (typeof parts)[number]) => {
    const wide = (p.to - p.from) / p.n;
    let most = 0;
    for (let i = 0; i < p.n; i++) {
      const a = Math.floor(p.from + i * wide),
        z = Math.min(p.to - 1, Math.floor(a + wide)),
        mid = (a + z) >> 1;
      cols[mid]!.forEach((r, k) => {
        for (const e of [0, 1] as const)
          most = Math.max(most, Math.abs(r[e] - (cols[a]![k]![e] + cols[z]![k]![e]) / 2));
      });
    }
    return most * 6 + wide;
  };
  for (;;) {
    const next = kept
      .filter((p) => used + p.many <= count && (p.to - p.from) / p.n > 2)
      .sort((a, b) => bend(b) - bend(a))[0];
    if (!next) break;
    next.n++;
    used += next.many;
  }
  const bars = kept.flatMap((p, k) => {
    // Up to the next part of the same letter, over any sliver too thin to be a bar.
    const next = kept[k + 1]?.from ?? p.to,
      close = next - p.to < 6 && cols.slice(p.to, next).every((runs) => runs.length);
    const wide = (p.to - p.from) / p.n;
    return Array.from({ length: p.n }, (_, i) => {
      const x = p.from + i * wide,
        left = cols[Math.floor(x)]!,
        right = cols[Math.min(p.to - 1, Math.floor(x + wide))]!;
      return left.map(([lt, lf], r): Bar => {
        const [rt, rf] = right[r]!,
          top = (lt + rt) / 2,
          foot = (lf + rf) / 2;
        return {
          x,
          y: top,
          w: wide + (i < p.n - 1 ? under : close && kept[k + 1] ? next - p.to + under / 2 : 0),
          h: foot - top,
          tone,
          cut: [lt - top, rt - top, lf - foot, rf - foot],
        };
      });
    }).flat();
  });
  // Any left over halve the tallest, which looks the same.
  while (bars.length && bars.length < count) {
    const at = bars.reduce((most, b, i) => (b.h > bars[most]!.h ? i : most), 0),
      b = bars[at]!,
      cut = b.cut!,
      half = b.h / 2;
    bars.splice(
      at,
      1,
      { ...b, h: half + under, cut: [cut[0], cut[1], 0, 0] },
      { ...b, y: b.y + half, h: half, cut: [0, 0, cut[2], cut[3]] },
    );
  }
  return bars.slice(0, count);
}

/** `text` as large as the space allows, centred. */
export const wordLay =
  (text: string, count: number, tone: string): Lay =>
  (w, h) => {
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!,
      face = (px: number) => `600 ${px}px "Instrument Sans", sans-serif`;
    pen.font = face(100);
    const size = Math.min((w / pen.measureText(text).width) * 97, h * 1.1),
      W = Math.ceil(w),
      H = Math.ceil(h);
    pen.canvas.width = W;
    pen.canvas.height = H;
    pen.font = face(size);
    pen.textAlign = 'center';
    pen.textBaseline = 'alphabetic';
    pen.fillText(text, W / 2, H / 2 + size * 0.35);
    const { data } = pen.getImageData(0, 0, W, H),
      cols = Array.from({ length: W }, (_, x) => runsOf((y) => data[(y * W + x) * 4 + 3]!, H));
    return cutWord(cols, count, tone);
  };
