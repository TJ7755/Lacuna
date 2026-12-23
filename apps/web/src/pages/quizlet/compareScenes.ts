// Where the comparison page's bars stand in each section: the same 120 all the way down.
import type { Bar, Lay } from '../../components/landing/flight';
import { MS_PER_DAY } from '@lacuna/core/fsrs/params';
import { EXAMPLE_NOW, EXAMPLE_START, type forecastExample } from './examReadinessModel';

export const N = 120;
const REST = 'hsl(var(--line-strong))',
  DONE = 'hsl(var(--accent))',
  C = 'var(--c)';
type Forecast = ReturnType<typeof forecastExample>;
type Points = Forecast['history'];

/** Recall between two worked-out points. */
function recallAt(points: Points, at: number) {
  const i = points.findLastIndex((p) => p.at <= at),
    a = points[Math.max(0, i)]!,
    b = points[i + 1];
  if (!b || b.at === a.at) return a.recall;
  return a.recall + ((b.recall - a.recall) * (at - a.at)) / (b.at - a.at);
}

/** How far along the chart today stands. */
export const todayAt = (days: number) => 14 / (14 + days);

/** Each bar is a moment. After today it is in two: what you'd keep anyway, and what today's review adds. */
export function forecastLay(card: Forecast, days: number): Lay {
  const share = todayAt(days),
    ahead = Math.round(((1 - share) * N) / (2 - share)),
    past = N - 2 * ahead,
    end = EXAMPLE_NOW + days * MS_PER_DAY;
  return (w, h) => {
    const gap = Math.min(4, w / 320),
      bar = (from: number, to: number, i: number, of: number) => {
        const one = ((to - from) * (w + gap)) / of;
        return { x: from * (w + gap) + i * one, w: one - gap };
      };
    return [
      ...Array.from({ length: past }, (_, i): Bar => {
        const up = h * recallAt(card.history, EXAMPLE_START + ((i + 0.5) / past) * 14 * MS_PER_DAY);
        return { ...bar(0, share, i, past), y: h - up, h: up, tone: REST };
      }),
      ...Array.from({ length: ahead }, (_, i): Bar[] => {
        const at = EXAMPLE_NOW + ((i + 1) / ahead) * (end - EXAMPLE_NOW),
          low = h * recallAt(card.unreviewed, at),
          high = Math.max(low + 2, h * recallAt(card.reviewed, at)),
          place = bar(share, 1, i, ahead);
        return [
          { ...place, y: h - low, h: low, tone: C },
          { ...place, y: h - high, h: high - low, tone: DONE },
        ];
      }).flat(),
    ];
  };
}

/** Bars side by side with no gap between them read as one block. */
const block = (x: number, y: number, w: number, h: number, n: number, tone: string): Bar[] =>
  Array.from({ length: n }, (_, i) => ({
    x: x + (i * w) / n,
    y,
    w: w / n + (i < n - 1 ? 1 : 0),
    h,
    tone,
  }));

/** What a review today adds to each card, most first. */
export const gainLay =
  (gains: number[]): Lay =>
  (w, h) => {
    const gap = Math.min(24, w / 30),
      one = (w + gap) / gains.length - gap,
      most = Math.max(...gains);
    return gains.flatMap((gain, i) => {
      const up = Math.max(6, (h * gain) / most);
      return block(i * (one + gap), h - up, one, up, N / gains.length, i === 0 ? DONE : REST);
    });
  };

/** Three sets, each its own pile of cards. */
export const setsLay: Lay = (w, h) => {
  const gap = Math.min(40, w / 24),
    one = (w + gap) / 3 - gap;
  return Array.from({ length: N }, (_, j) => {
    const set = Math.floor(j / 40),
      n = j % 40,
      high = Math.min(h * 0.5, one * 0.8),
      step = (one * 0.3) / 39;
    return {
      x: set * (one + gap) + (39 - n) * step,
      w: one * 0.7,
      y: h - high - (39 - n) * ((h * 0.3) / 39),
      h: n === 39 ? high : 2.5,
      tone: REST,
    };
  });
};
const NOTES = 6,
  CARDS = 26,
  ASKED = 8;
/** One course: every lesson with its notes, its cards and its questions. */
export const courseLay: Lay = (w, h) => {
  const gap = Math.min(40, w / 24),
    one = (w + gap) / 3 - gap,
    inner = Math.min(8, one / 20);
  return Array.from({ length: N }, (_, j) => {
    const x = Math.floor(j / 40) * (one + gap),
      n = j % 40,
      top = h * 0.3,
      mid = h * 0.72;
    if (n < NOTES)
      return {
        x,
        w: one * [1, 0.92, 0.97, 0.85, 0.95, 0.55][n]!,
        y: (n * top) / NOTES,
        h: Math.min(7, top / NOTES / 2),
        tone: REST,
      };
    if (n < NOTES + CARDS) {
      const i = n - NOTES,
        step = (one + 2) / CARDS,
        up = (mid - top) * (0.25 + 0.7 * Math.abs(Math.sin(j * 2.4)));
      return { x: x + i * step, w: step - 2, y: mid - up, h: up, tone: i < 9 ? C : DONE };
    }
    const i = n - NOTES - CARDS,
      step = (one + inner) / (ASKED / 2),
      row = Math.floor(i / 4),
      high = (h - mid - 16 - inner) / 2;
    return {
      x: x + (i % 4) * step,
      w: step - inner,
      y: mid + 16 + row * (high + inner),
      h: high,
      tone: REST,
    };
  });
};

/** One group for each way to practise. The one in use stands up, and each right answer fills some of it. */
export const formatsLay =
  (now: number, right: number[]): Lay =>
  (w, h) => {
    const size = N / right.length,
      gap = Math.min(16, w / 60),
      one = (w + gap) / right.length - gap,
      thin = w > 700 ? 2 : 1;
    return Array.from({ length: N }, (_, j) => {
      const group = Math.floor(j / size),
        i = j % size,
        filled = i < Math.min(size, right[group]! * 6),
        up =
          h *
          (group === now
            ? 0.42 + 0.5 * Math.sin((Math.PI * (i + 0.5)) / size) + (filled ? 0.08 : 0)
            : 0.1);
      return {
        x: group * (one + gap) + (i * (one + thin)) / size,
        w: (one + thin) / size - thin,
        y: h - up,
        h: up,
        tone: filled ? DONE : group === now ? C : REST,
      };
    });
  };

/** Lying down, they rule the table, Lacuna's column picked out. Other rows are a new arrangement. */
export const tableLay =
  (_rows: string): Lay =>
  (w, _h, slot) => {
    const o = slot.getBoundingClientRect(),
      rows = [...slot.querySelectorAll('tr[data-rule]')].map((r) => r.getBoundingClientRect()),
      ours = slot.querySelector('[data-ours]')!.getBoundingClientRect();
    const edges = [0, ours.left - o.left, ours.right - o.left, w];
    return rows.flatMap((row, line) => {
      const many =
        Math.floor(((line + 1) * N) / rows.length) - Math.floor((line * N) / rows.length);
      let left = many;
      // Each column takes whole bars of its own, so the colour changes exactly at its edge.
      return edges.slice(1).flatMap((to, col) => {
        const from = edges[col]!,
          n = col === 2 ? left : Math.min(left, Math.round((many * (to - from)) / w));
        left -= n;
        return block(from, row.bottom - o.top - 2, to - from, 2, n, col === 1 ? C : REST);
      });
    });
  };

export const COPIES = ['Course', 'Amira', 'Ben', 'Chloe', 'Dev'];
const ADDED = 5;
/** Your course and every pupil's copy of it. What you add lands in all of them; their own progress stays put. */
export const copiesLay =
  (updated: boolean): Lay =>
  (w, h) => {
    const size = N / COPIES.length,
      gap = Math.min(36, w / 28),
      one = (w + gap) / COPIES.length - gap,
      thin = w > 700 ? 2 : 1;
    return Array.from({ length: N }, (_, j) => {
      const copy = Math.floor(j / size),
        i = j % size,
        fresh = i >= size - ADDED,
        seen = size - ADDED,
        // Without the new cards, the others have the whole width.
        step = (one + thin) / (updated ? size : seen),
        own = 0.2 + 0.72 * Math.abs(Math.sin(copy * 1.7 + i * (0.5 + copy * 0.23))),
        up = h * (fresh ? (updated ? (copy ? 0.3 : 1) : 0) : copy ? own : 1);
      return {
        x: copy * (one + gap) + Math.min(i * step, one),
        w: Math.max(1, step - thin),
        y: h - up,
        h: up,
        tone: fresh ? DONE : copy ? REST : C,
      };
    });
  };

export const MOST_CARDS = 6;
/** Where each pasted card lies. */
export function pastedAt(w: number, h: number, n: number) {
  const across = Math.min(n, w < 560 ? 2 : 3),
    down = Math.ceil(n / across) || 1,
    gap = 12,
    one = (w + gap) / across - gap,
    high = Math.min(170, (h + gap) / down - gap);
  return Array.from({ length: n }, (_, i) => ({
    x: (i % across) * (one + gap),
    y: Math.floor(i / across) * (high + gap),
    w: one,
    h: high,
  }));
}
export const pastedLay =
  (n: number): Lay =>
  (w, h) =>
    n === 0
      ? block(0, h - 3, w, 3, N, REST)
      : pastedAt(w, h, n).flatMap((b) => block(b.x, b.y, b.w, b.h, N / n, 'var(--hue)'));

/** Side by side, they are the button. */
export const endLay: Lay = (w, h) =>
  Array.from({ length: N }, (_, j) => {
    const r = h / 2,
      mid = ((j + 0.5) * w) / N,
      edge = Math.min(mid, w - mid),
      half = edge < r ? Math.sqrt(r * r - (r - edge) ** 2) : r;
    return { x: (j * w) / N, w: w / N + (j < N - 1 ? 1 : 0), y: r - half, h: half * 2, tone: DONE };
  });
