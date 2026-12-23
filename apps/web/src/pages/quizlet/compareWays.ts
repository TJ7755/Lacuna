// How the comparison page's bars travel between its sections. None repeats another, or the landing page's.
import { clamp, mix, smooth, type Way } from '../../components/landing/ways';

const part = (u: number, from: number, to: number) => clamp((u - from) / (to - from)),
  hump = (t: number) => Math.sin(Math.PI * t);

/** Up through one narrow jet, then down to where each belongs. */
export const fountain: Way = (u, r, a, b, wide) => {
  const own = clamp(u * 1.5 - 0.5 * Math.abs(2 * r - 1)),
    e = smooth(own),
    jet = hump(own) ** 2,
    x = mix(a.x + a.w / 2, b.x + b.w / 2, e),
    w = mix(a.w, b.w, e) * (1 - 0.4 * jet),
    h = mix(a.h, b.h, e) * (1 - 0.72 * jet);
  return {
    x: mix(x, wide / 2 + (r - 0.5) * 90, jet) - w / 2,
    y: mix(a.y + a.h, b.y + b.h, own ** 1.6) - h - 90 * jet,
    w,
    h,
    pale: 0.35 * jet,
    tint: e,
  };
};

/** Each falls onto its side against the next, slides, and is stood up again. */
export const topple: Way = (u, r, a, b) => {
  const own = clamp(u * 1.8 - 0.8 * r),
    e = smooth(own),
    flat = smooth(part(own, 0, 0.4)) * (1 - smooth(part(own, 0.6, 1))),
    w = mix(mix(a.w, b.w, e), Math.min(90, mix(a.h, b.h, e)), flat),
    h = mix(mix(a.h, b.h, e), 5, flat);
  return {
    x: mix(a.x + a.w / 2, b.x + b.w / 2, e) - w / 2,
    y: mix(a.y + a.h, b.y + b.h, own ** 1.8) - h,
    w,
    h,
    pale: 0.35 * hump(own),
    tint: e,
  };
};

/** One swell rolls through them on the way down. */
export const swell: Way = (u, r, a, b) => {
  const e = smooth(u),
    lift = hump(clamp(u * 2 - r)) ** 2,
    w = mix(a.w, b.w, e),
    h = mix(a.h, b.h, e) * (1 + 0.5 * lift);
  return {
    x: mix(a.x + a.w / 2, b.x + b.w / 2, e) - w / 2,
    y: mix(a.y + a.h, b.y + b.h, e) - h - 70 * lift,
    w,
    h,
    pale: 0.3 * hump(u),
    tint: e,
  };
};

/** Drawn out thin, a line at a time. */
export const thread: Way = (u, r, a, b) => {
  const own = clamp(u * 1.9 - 0.9 * r),
    thin = smooth(part(own, 0, 0.45)),
    go = smooth(part(own, 0.15, 0.85)),
    long = smooth(part(own, 0.55, 1)),
    w = mix(a.w, b.w, long),
    h = mix(a.h, b.h, thin);
  return {
    x: mix(a.x + a.w / 2, b.x + b.w / 2, go) - w / 2,
    y: mix(a.y + a.h, b.y + b.h, go) - h,
    w,
    h,
    pale: 0.3 * hump(own),
    tint: go,
  };
};

/** Whole copies set off together, one after another. */
export const post: Way = (u, r, a, b, wide) => {
  const copy = Math.min(4, Math.floor(r * 5)),
    own = clamp(u * 2 - copy * 0.25),
    e = smooth(own),
    w = mix(a.w, b.w, smooth(part(own, 0, 0.5))),
    h = mix(a.h, b.h, smooth(part(own, 0.45, 1)));
  return {
    x: mix(a.x + a.w / 2, b.x + b.w / 2, e) - w / 2 - wide * 0.05 * hump(own),
    y: mix(a.y + a.h, b.y + b.h, own ** 1.5) - h,
    w,
    h,
    pale: 0.3 * hump(own),
    tint: e,
  };
};

/** Tipped to one side, then poured into place. */
export const pour: Way = (u, r, a, b, wide) => {
  const own = clamp(u * 1.8 - 0.8 * (1 - r)),
    tip = smooth(part(own, 0, 0.45)),
    fall = part(own, 0.3, 1) ** 1.9,
    in_ = smooth(part(own, 0.5, 1)),
    spout = wide * 0.86 + 26 * Math.sin(r * 40),
    w = mix(mix(a.w, 8, tip), b.w, in_),
    h = mix(mix(a.h, 26, tip), b.h, in_);
  return {
    x: mix(mix(a.x + a.w / 2, spout, tip), b.x + b.w / 2, in_) - w / 2,
    y: mix(a.y + a.h, b.y + b.h, fall) - h,
    w,
    h,
    pale: 0.3 * hump(own),
    tint: in_,
  };
};

/** Round once in a ring, then each to its place in the word. */
export const ring: Way = (u, r, a, b, wide) => {
  const e = smooth(u),
    out = smooth(part(u, 0.1, 0.4)) * (1 - smooth(part(u, 0.5 + 0.2 * r, 0.8 + 0.2 * r))),
    turn = 2 * Math.PI * (r + u * 0.9),
    far = Math.min(230, wide * 0.36),
    w = mix(mix(a.w, b.w, e), 9, out),
    h = mix(mix(a.h, b.h, e), 9, out);
  return {
    x: mix(mix(a.x + a.w / 2, b.x + b.w / 2, e), wide / 2 + Math.cos(turn) * far, out) - w / 2,
    y:
      mix(
        mix(a.y + a.h / 2, b.y + b.h / 2, e),
        mix(a.y + a.h / 2, b.y + b.h / 2, 0.25 + 0.5 * u) + Math.sin(turn) * far,
        out,
      ) -
      h / 2,
    w,
    h,
    pale: 0.2 * hump(u),
    tint: e,
  };
};
