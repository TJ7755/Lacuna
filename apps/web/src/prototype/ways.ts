// PROTOTYPE, throwaway. The ways a bar can travel from one section of the landing page to the next. Each is a pure function of the scroll.
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** `u` is how far the scroll has got between the sections, `r` the bar's place from 0 to 1, and `wide` the page's width. `pale` is how far it fades into the page. */
export type Way = (
  u: number,
  r: number,
  a: Box,
  b: Box,
  wide: number,
) => Box & { pale: number; tint: number };

export const clamp = (n: number, a = 0, z = 1) => Math.min(z, Math.max(a, n)),
  smooth = (t: number) => t * t * (3 - 2 * t),
  mix = (p: number, q: number, k: number) => p + (q - p) * k;
const part = (u: number, from: number, to: number) => clamp((u - from) / (to - from)),
  hump = (t: number) => Math.sin(Math.PI * t);
/** From a middle, a foot and a size. */
const on = (cx: number, foot: number, w: number, h: number, pale: number, tint: number) => ({
  x: cx - w / 2,
  y: foot - h,
  w,
  h,
  pale,
  tint,
});
const ends = (a: Box, b: Box) => ({
  ax: a.x + a.w / 2,
  bx: b.x + b.w / 2,
  af: a.y + a.h,
  bf: b.y + b.h,
});

/** The bars that are the logo's dot, as a share of them all. They stand between its strokes, so none cross on the way to the button. */
export const DOT = [0.43, 0.57] as const;

export const WAYS = {
  /** The whole chart draws in, all together. */
  narrow: (u, _r, a, b) => {
    const e = smooth(u),
      { ax, bx, af, bf } = ends(a, b);
    return on(
      mix(ax, bx, e),
      mix(af, bf, e),
      mix(a.w, b.w, e),
      mix(a.h, b.h, e),
      0.25 * hump(u),
      e,
    );
  },
  /** Each finds its day, then falls onto it. The first day fills first. */
  drop: (u, _r, a, b, wide) => {
    const own = clamp(u * 1.7 - 0.7 * clamp(b.x / wide)),
      e = smooth(clamp(own * 1.7)),
      fall = own ** 2.4,
      { ax, bx, af, bf } = ends(a, b);
    return on(
      mix(ax, bx, e),
      mix(af, bf, fall),
      mix(a.w, b.w, e),
      mix(a.h, b.h, e) * (1 + 0.35 * hump(own)),
      0.35 * hump(own),
      e,
    );
  },
  /** Out of the stacks and over, the last day first. */
  hop: (u, r, a, b) => {
    const own = clamp(u * 1.6 - 0.6 * (1 - r)),
      e = smooth(own),
      { ax, bx, af, bf } = ends(a, b);
    return on(
      mix(ax, bx, e),
      mix(af, bf, e) - 190 * hump(own),
      mix(a.w, b.w, e) * (1 - 0.25 * hump(own)),
      mix(a.h, b.h, e ** 2),
      0.4 * hump(own),
      e,
    );
  },
  /** They sink into one line, which ripples down the page and stands up again. */
  fold: (u, r, a, b) => {
    const down = smooth(part(u, 0, 0.32)),
      go = smooth(part(u, 0.18, 0.78)),
      up = smooth(part(u, 0.62 + 0.14 * r, 0.86 + 0.14 * r)),
      { ax, bx, af, bf } = ends(a, b);
    return on(
      mix(ax, bx, go),
      mix(af, bf, go) + 34 * Math.sin(r * 7 + go * 6) * hump(go),
      mix(a.w, b.w, go) + 2 * hump(go),
      u < 0.5 ? mix(a.h, 5, down) : mix(5, b.h, up),
      0.2 * hump(go),
      go,
    );
  },
  /** Pushed onto the shelf from the right, one against the next. */
  shelve: (u, r, a, b, wide) => {
    const own = clamp(u * 1.5 - 0.5 * r),
      e = smooth(clamp(own * 1.45)),
      x = 1 - (1 - own) ** 3,
      { ax, bx, af, bf } = ends(a, b);
    return on(
      mix(ax, bx, x) + wide * 0.42 * hump(own) * (1 - own),
      mix(af, bf, e),
      mix(a.w, b.w, e),
      mix(a.h, b.h, e),
      0.4 * hump(own),
      e,
    );
  },
  /** Collected into one pack, then dealt out. */
  deal: (u, r, a, b, wide) => {
    const own = clamp(u * 2.3 - 0.15 * r),
      out = clamp((u - 0.46) * 3 - 0.62 * r),
      g = smooth(own),
      d = smooth(out),
      { ax, bx, af, bf } = ends(a, b),
      px = wide / 2 + (r - 0.5) * 18,
      pf = mix(af, bf, 0.3 + 0.16 * u) - r * 14;
    return on(
      mix(mix(ax, px, g), bx, d),
      mix(mix(af, pf, g), bf, d ** 1.4),
      mix(mix(a.w, 76, g), b.w, d),
      mix(mix(a.h, 104, g), b.h, d),
      0.25 * hump(out),
      Math.max(d, 0.5 * g),
    );
  },
  /** Laid flat at the start of its phrase, then drawn along it, in reading order. */
  draw: (u, r, a, b) => {
    const own = clamp(u * 2 - r),
      e = smooth(clamp(own * 1.6)),
      line = smooth(part(own, 0.6, 1)),
      { ax, af } = ends(a, b);
    return {
      x: mix(ax - a.w / 2, b.x, e),
      y: mix(af - a.h, b.y, e),
      w: mix(mix(a.w, 3, e), b.w, line),
      h: mix(a.h, b.h, e),
      pale: 0.45 * hump(own),
      tint: e,
    };
  },
  /** Written like a pen would: one stroke, then the other, and the dot falls in last. */
  write: (u, r, a, b) => {
    const dot = r >= DOT[0] && r < DOT[1],
      late = dot ? 0.5 : r * 0.45,
      own = clamp((u - late) / 0.5),
      e = smooth(own),
      { ax, bx, af, bf } = ends(a, b);
    return on(
      mix(ax, bx, dot ? smooth(clamp(own * 1.6)) : e),
      mix(af, bf, dot ? own ** 2.2 : e) - (dot ? 120 : 46) * hump(own),
      mix(a.w, b.w, e),
      mix(a.h, b.h, e ** 1.6),
      0.4 * hump(own),
      e,
    );
  },
  /** Drawn together from both ends. */
  gather: (u, r, a, b) => {
    const own = clamp(u * 1.45 - 0.45 * (1 - Math.abs(2 * r - 1))),
      e = smooth(own),
      { ax, bx, af, bf } = ends(a, b);
    return on(
      mix(ax, bx, e),
      mix(af, bf, e ** 1.3),
      mix(a.w, b.w, e) * (1 + 0.6 * hump(own)),
      mix(a.h, b.h, e),
      0.4 * hump(own),
      e,
    );
  },
} satisfies Record<string, Way>;
