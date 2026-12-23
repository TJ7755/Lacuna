// Where the landing page's hundred bars stand in each section. Everything here is a pure function of what the reader has done.
import { libraryCourses } from '../../library/catalogue';
import { OTHER_SUBJECT_HUE, SUBJECT_HUES } from '../public/subjects';
import type { Bar, Lay } from './flight';
import { CARDS, PAPER, PUPILS, SCORES, TOPICS } from './sample';

export type Done = Record<number, number>;

export const N = 100,
  LONGEST = 60,
  SOONEST = 7;
const DUE = CARDS.length,
  REST = 'hsl(var(--line-strong))',
  DONE = 'hsl(var(--accent))',
  C = 'var(--c)';
/** Recall on exam day, weakest first. */
const RECALL = Array.from({ length: N }, (_, j) => 0.05 + 0.92 * (j / (N - 1)) ** 1.7);
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const row = (w: number, h: number, j: number, tall: number, tone: string, gap: number): Bar => ({
  x: (j * (w + gap)) / N,
  w: (w + gap) / N - gap,
  y: h * (1 - tall),
  h: h * tall,
  tone,
});
export const tall = (done: Done, j: number) => done[j] ?? RECALL[j]!;
export const shade = (done: Done, j: number) => (done[j] !== undefined ? DONE : j < DUE ? C : REST);

export const heroLay =
  (done: Done, over?: number): Lay =>
  (w, h) =>
    RECALL.map((_, j) =>
      row(
        w,
        h,
        j,
        tall(done, j),
        j === over ? 'hsl(var(--ink))' : shade(done, j),
        Math.min(4, w / 400),
      ),
    );
export const studyLay =
  (done: Done): Lay =>
  (w, h) =>
    RECALL.map((_, j) => row(w, h, j, tall(done, j), shade(done, j), w > 700 ? 2 : 1));

/** The cards shared out over the days to the exam. */
export function planFor(done: Done, days: number) {
  // What is already done takes the first places, so getting ahead shows as days already filled.
  const all = RECALL.map((_, j) => j).sort(
      (x, y) => Number(done[y] !== undefined) - Number(done[x] !== undefined) || x - y,
    ),
    used: number[] = [],
    where: [number, number][] = [];
  all.forEach((j, n) => {
    const d = Math.floor((n * days) / N);
    where[j] = [d, used[d] ?? 0];
    used[d] = (used[d] ?? 0) + 1;
  });
  const most = Math.max(...used);
  const lay: Lay = (w, h) => {
    const one = w / LONGEST,
      gap = Math.min(3, one / 4),
      up = Math.min(h / most, h * 0.24);
    return where.map(([d, n], j) => ({
      x: d * one,
      w: one - gap,
      y: h - (n + 1) * up + gap,
      h: up - gap,
      tone: done[j] !== undefined ? DONE : d === 0 ? C : REST,
    }));
  };
  return { lay, daily: Math.max(1, Math.round(N / days)) };
}

/** What practising each day does, up to the exam. A simplified schedule on a real forgetting curve: recall falls to 90% after `s` days, and each review makes `s` longer. */
export function playOut(done: Done, days: number) {
  const now = RECALL.map((_, j) => {
      const r = tall(done, j);
      const s = 1 + 12 * r;
      return { s, last: -((r ** -2 - 1) * 81 * s) / 19 };
    }),
    most = Math.max(5, Math.ceil(190 / days));
  const recall = (c: { s: number; last: number }, d: number) =>
      (1 + (19 / 81) * ((d - c.last) / c.s)) ** -0.5,
    holds = (j: number) => 1.6 + ((j * 61) % 100) / 45;
  const pick = (d: number) =>
    now
      .map((c, j) => ({ j, r: recall(c, d) }))
      .filter((x) => x.r < 0.87)
      .sort((a, b) => a.r - b.r)
      .slice(0, most)
      .map((x) => x.j);
  let next = pick(1);
  return Array.from({ length: days + 1 }, (_, d) => {
    const did = new Set(d ? next : []);
    did.forEach((j) => {
      now[j]!.s = Math.max(1.4 + holds(j), now[j]!.s * holds(j));
      now[j]!.last = d;
    });
    next = pick(d + 1);
    const soon = new Set(next),
      r = now.map((c) => Math.min(0.995, recall(c, d)));
    return {
      mean: mean(r),
      lay: ((w, h) =>
        r.map((up, j) =>
          row(
            w,
            h,
            j,
            up,
            d === days || did.has(j) ? DONE : soon.has(j) ? C : REST,
            w > 700 ? 3 : 1,
          ),
        )) as Lay,
    };
  });
}

/** The paper: which question each of its hundred marks belongs to. */
const SIZES = [
  1, 2, 3, 4, 2, 1, 6, 3, 2, 4, 1, 3, 2, 5, 3, 4, 2, 6, 3, 3, 1, 4, 2, 3, 6, 2, 4, 3, 1, 6, 2, 4, 2,
];
const PLACES = SIZES.flatMap((n, q) => Array.from({ length: n }, () => q));
export const HERE = [
  SIZES.slice(0, 18).reduce((a, b) => a + b, 0),
  SIZES.slice(0, 19).reduce((a, b) => a + b, 0),
];
const EARLIER = (j: number) => (j * 7 + PLACES[j]! * 3) % 5 !== 0;
export const paperAt = (w: number, j: number) => {
  const gap = Math.min(7, w / 130),
    one = (w - gap * (SIZES.length - 1) + 1) / N;
  return { x: j * one + PLACES[j]! * gap, w: Math.max(1, one - 1) };
};

export const paperLay =
  (given: boolean[][]): Lay =>
  (w, h) =>
    PLACES.map((_, j) => {
      const own = HERE.findIndex((start, i) => j >= start && j < start + PAPER[i]!.points.length),
        won = own >= 0 ? given[own]?.[j - HERE[own]!] : j < HERE[0]! && EARLIER(j),
        up = won ? 1 : 0.06;
      return {
        ...paperAt(w, j),
        y: h * (1 - up),
        h: h * up,
        tone: won ? DONE : own >= 0 && own === given.length ? C : REST,
      };
    });

/** The Library's real courses as books: thicker with more cards, taller with more marks of practice. */
export const BOOKS = libraryCourses
  .filter((c) => c.stats && c.shareUrl)
  .sort((a, b) => a.subject.localeCompare(b.subject) || a.board.localeCompare(b.board));
const THICK = (() => {
  const all = BOOKS.reduce((n, c) => n + c.stats!.cards, 0),
    exact = BOOKS.map((c) => (c.stats!.cards * N) / all),
    whole = exact.map((n) => Math.max(3, Math.floor(n)));
  const order = exact.map((n, i) => ({ i, left: n - whole[i]! })).sort((a, b) => b.left - a.left);
  for (let k = 0, spare = N - whole.reduce((a, b) => a + b, 0); k < spare; k++)
    whole[order[k % order.length]!.i]!++;
  return whole;
})();
const MARKS = BOOKS.map((c) => c.stats!.practiceMarks),
  SHORT = Math.min(...MARKS),
  TALLEST = Math.max(...MARKS);
/** Where each book stands. Two shelves on a narrow page. */
export function shelfAt(w: number, h: number) {
  const rows = w < 700 ? 2 : 1,
    half = Math.ceil(BOOKS.length / rows),
    gap = rows > 1 ? 3 : 4,
    high = (h - (rows - 1) * 28) / rows;
  return BOOKS.map((_, i) => {
    const line = Math.floor(i / half),
      from = line * half,
      mates = THICK.slice(from, from + half),
      one = (w - gap * (mates.length - 1)) / mates.reduce((a, b) => a + b, 0),
      before = THICK.slice(from, i).reduce((a, b) => a + b, 0),
      tall = high * (0.66 + 0.28 * ((MARKS[i]! - SHORT) / (TALLEST - SHORT)));
    return {
      x: before * one + (i - from) * gap,
      w: THICK[i]! * one,
      h: tall,
      y: line * (high + 28) + high - tall,
      one,
    };
  });
}

export const shelfLay =
  (book?: number): Lay =>
  (w, h) =>
    shelfAt(w, h).flatMap((b, i) =>
      Array.from({ length: THICK[i]! }, (_, n) => ({
        x: b.x + n * b.one,
        w: b.one + (n < THICK[i]! - 1 ? 0.6 : 0),
        y: b.y - (i === book ? 18 : 0),
        h: b.h,
        tone: SUBJECT_HUES[BOOKS[i]!.subject] ?? OTHER_SUBJECT_HUE,
      })),
    );

const pupils = PUPILS.map((name, p) => ({ name, p, r: mean(SCORES[p]!) })).sort(
  (a, b) => b.r - a.r,
);
const topics = TOPICS.map((name, q) => ({
  name,
  q,
  r: mean(SCORES.map((s) => s[q]!)),
  order: PUPILS.map((_, p) => p).sort((a, b) => SCORES[b]![q]! - SCORES[a]![q]! || a - b),
}));
export const CLASS = { pupils, topics, low: topics.reduce((a, b) => (b.r < a.r ? b : a)) };
export const STRUGGLING = 3;

export type ClassOrder = 'question' | 'pupil';
export const groupLay =
  (by: ClassOrder): Lay =>
  (w, h) =>
    Array.from({ length: N }, (_, j) => {
      const q = Math.floor(j / 20),
        p = CLASS.topics[q]!.order[j % 20]!,
        r = SCORES[p]![q]!,
        up = Math.max(0.03, r),
        many = by === 'question',
        gap = many ? Math.min(28, w / 40) : Math.min(12, w / 90),
        size = many ? 20 : 5,
        sets = N / size;
      const set = many ? q : CLASS.pupils.findIndex((x) => x.p === p),
        n = many ? j % 20 : q,
        wide = (w + gap) / sets - gap,
        thin = many ? 2 : 1,
        one = (wide + thin) / size;
      return {
        x: set * (wide + gap) + n * one,
        w: Math.max(1, one - thin),
        y: h * (1 - up),
        h: h * up,
        tone: (many ? q === CLASS.low.q : set >= PUPILS.length - STRUGGLING) ? C : REST,
      };
    });

/** Lying along the phrases, they are the highlighter. */
export const sayLay: Lay = (_w, _h, slot) => {
  const o = slot.getBoundingClientRect(),
    lines = [...slot.querySelectorAll('mark')]
      .flatMap((el) => [...el.getClientRects()])
      .map((r) => ({
        x: r.left - o.left - 5,
        y: r.top - o.top + r.height * 0.1,
        w: r.width + 10,
        h: r.height * 0.84,
      })),
    all = lines.reduce((n, l) => n + l.w, 0);
  let n = 0,
    sum = 0;
  return lines.flatMap((l, i) => {
    sum += l.w;
    const upto = i === lines.length - 1 ? N : Math.max(n + 1, Math.round((sum / all) * N)),
      k = upto - n;
    n = upto;
    return Array.from({ length: k }, (_, j) => ({
      x: l.x + (j * l.w) / k,
      w: l.w / k + (j < k - 1 ? 0.6 : 0),
      y: l.y,
      h: l.h,
      tone: 'color-mix(in srgb, hsl(var(--accent)) var(--stroke), hsl(var(--paper)))',
    }));
  });
};
/** Side by side, they are the button. */
export const endLay: Lay = (w, h) =>
  Array.from({ length: N }, (_, j) => {
    const r = h / 2,
      mid = ((j + 0.5) * w) / N,
      edge = Math.min(mid, w - mid),
      half = edge < r ? Math.sqrt(r * r - (r - edge) ** 2) : r;
    return { x: (j * w) / N, w: w / N + 0.6, y: r - half, h: half * 2, tone: DONE };
  });
