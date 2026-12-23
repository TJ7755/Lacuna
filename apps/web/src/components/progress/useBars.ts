import { useCallback, useEffect, useRef } from 'react';
import type { Mark } from './chart';

type Colour = [number, number, number];
interface Bar {
  /** Position now, its speed and where it is going: x, y, width, height and opacity. */
  at: number[];
  speed: number[];
  to: number[];
  colour: Colour;
  wants: Colour;
  wait: number;
  settled: boolean;
  gone?: boolean;
}

/** Bars overshoot a little, so the sheet reaches past the top of the chart. */
const HEADROOM = 12;
const STIFF = 230;
const DAMP = 25.5;
const FADE = 30;
const FAINT = 0.28;
/** How long the last bar waits for the first, however many there are. */
const STAGGER = 0.11;
const TONES: Record<Mark['tone'], string | ((hue: string) => string)> = {
  due: (hue) => hue,
  done: 'hsl(var(--accent))',
  rest: 'hsl(var(--line-strong))',
  busy: (hue) => `color-mix(in oklab, ${hue} 45%, hsl(var(--line)))`,
  day: 'hsl(var(--line))',
  weekend: 'color-mix(in oklab, hsl(var(--line)) 50%, hsl(var(--paper)))',
};
const still = () => [0, 0, 0, 0, 0];

/**
 * Draws bars on one canvas, each on its own spring. Asking again while they are moving bends
 * their path instead of restarting it. The loop stops once every bar has settled.
 */
export function useBars(multiplier: number) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pace = useRef(multiplier);
  pace.current = multiplier;
  const engine = useRef<{
    show: (marks: Mark[], pointed: ReadonlySet<string> | undefined, jump: boolean) => void;
  }>(null);

  useEffect(() => {
    const sheet = canvas.current;
    const ink = sheet?.getContext('2d');
    const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (!sheet || !ink || !dot) return;
    dot.canvas.width = dot.canvas.height = 1;
    const probe = document.createElement('i');
    probe.hidden = true;
    sheet.after(probe);
    const live = new Map<string, Bar>();
    const tones = new Map<string, Colour>();
    let frameId = 0;
    let last = 0;
    let cssWidth = sheet.clientWidth;
    let cssHeight = sheet.clientHeight;
    let shown: Parameters<NonNullable<typeof engine.current>['show']> | undefined;

    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            cssWidth = sheet.clientWidth;
            cssHeight = sheet.clientHeight;
          });
    resizeObserver?.observe(sheet);

    const colourOf = ({ tone, hue }: Mark): Colour => {
      const css = TONES[tone];
      const key = typeof css === 'string' ? css : css(hue);
      let colour = tones.get(key);
      if (!colour) {
        probe.style.color = key;
        dot.clearRect(0, 0, 1, 1);
        dot.fillStyle = getComputedStyle(probe).color;
        dot.fillRect(0, 0, 1, 1);
        const [r, g, b] = dot.getImageData(0, 0, 1, 1).data;
        colour = [r, g, b];
        tones.set(key, colour);
      }
      return colour;
    };

    const draw = (settled: boolean) => {
      if (cssWidth === 0 || cssHeight === 0) {
        cssWidth = sheet.clientWidth;
        cssHeight = sheet.clientHeight;
      }
      const ratio = window.devicePixelRatio || 1;
      const width = Math.round(cssWidth * ratio);
      const height = Math.round(cssHeight * ratio);
      if (sheet.width !== width || sheet.height !== height) {
        sheet.width = width;
        sheet.height = height;
      }
      ink.clearRect(0, 0, width, height);
      let lastR = -1;
      let lastG = -1;
      let lastB = -1;
      let lastA = -1;
      for (const { at, colour } of live.values()) {
        const alpha = at[4];
        if (alpha <= 0.001) continue;
        const r = Math.round(colour[0]);
        const g = Math.round(colour[1]);
        const b = Math.round(colour[2]);
        const aKey = Math.round(alpha * 1000);
        if (r !== lastR || g !== lastG || b !== lastB || aKey !== lastA) {
          lastR = r;
          lastG = g;
          lastB = b;
          lastA = aKey;
          ink.fillStyle =
            aKey >= 1000 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${aKey / 1000})`;
        }
        const x = at[0] * ratio;
        const y = (at[1] + HEADROOM) * ratio;
        const w = at[2] * ratio;
        const h = at[3] * ratio;
        if (settled) {
          const left = Math.round(x);
          const top = Math.round(y);
          ink.fillRect(left, top, Math.max(1, Math.round(x + w) - left), Math.round(y + h) - top);
        } else {
          ink.fillRect(x, y, w > 0.5 ? w : 0.5, h > 0 ? h : 0);
        }
      }
    };

    const frame = (now: number) => {
      const step = Math.min(0.034, (now - last) / 1000) / (pace.current || 1);
      last = now;
      const dt = step * 0.25;
      const near = 1 - Math.exp(-step * 12);
      let moving = false;
      for (const [key, bar] of live) {
        if (bar.settled) continue;
        if (bar.wait > 0) {
          bar.wait -= step;
          moving = true;
          continue;
        }
        const at = bar.at;
        const speed = bar.speed;
        const to = bar.to;
        let a0 = at[0],
          a1 = at[1],
          a2 = at[2],
          a3 = at[3],
          a4 = at[4];
        let v0 = speed[0],
          v1 = speed[1],
          v2 = speed[2],
          v3 = speed[3],
          v4 = speed[4];
        const t0 = to[0],
          t1 = to[1],
          t2 = to[2],
          t3 = to[3],
          t4 = to[4];
        for (let part = 0; part < 4; part += 1) {
          v0 += ((t0 - a0) * STIFF - v0 * DAMP) * dt;
          a0 += v0 * dt;
          v1 += ((t1 - a1) * STIFF - v1 * DAMP) * dt;
          a1 += v1 * dt;
          v2 += ((t2 - a2) * STIFF - v2 * DAMP) * dt;
          a2 += v2 * dt;
          v3 += ((t3 - a3) * STIFF - v3 * DAMP) * dt;
          a3 += v3 * dt;
          v4 += ((t4 - a4) * STIFF - v4 * FADE) * dt;
          a4 += v4 * dt;
        }
        const d0 = Math.abs(t0 - a0) + Math.abs(v0) * 0.03;
        const d1 = Math.abs(t1 - a1) + Math.abs(v1) * 0.03;
        const d2 = Math.abs(t2 - a2) + Math.abs(v2) * 0.03;
        const d3 = Math.abs(t3 - a3) + Math.abs(v3) * 0.03;
        const d4 = (Math.abs(t4 - a4) + Math.abs(v4) * 0.03) * 60;
        const far = Math.max(d0, d1, d2, d3, d4);
        const c = bar.colour;
        const w = bar.wants;
        c[0] += (w[0] - c[0]) * near;
        c[1] += (w[1] - c[1]) * near;
        c[2] += (w[2] - c[2]) * near;
        const colourFar = Math.abs(w[0] - c[0]) + Math.abs(w[1] - c[1]) + Math.abs(w[2] - c[2]);
        if (far > 0.3 || colourFar > 0.5) {
          at[0] = a0;
          at[1] = a1;
          at[2] = a2;
          at[3] = a3;
          at[4] = a4 < 0 ? 0 : a4 > 1 ? 1 : a4;
          speed[0] = v0;
          speed[1] = v1;
          speed[2] = v2;
          speed[3] = v3;
          speed[4] = v4;
          moving = true;
        } else if (bar.gone) {
          live.delete(key);
        } else {
          at[0] = t0;
          at[1] = t1;
          at[2] = t2;
          at[3] = t3;
          at[4] = t4;
          speed[0] = 0;
          speed[1] = 0;
          speed[2] = 0;
          speed[3] = 0;
          speed[4] = 0;
          c[0] = w[0];
          c[1] = w[1];
          c[2] = w[2];
          bar.settled = true;
        }
      }
      draw(!moving);
      frameId = moving ? requestAnimationFrame(frame) : 0;
    };

    const show = (marks: Mark[], pointed: ReadonlySet<string> | undefined, jump: boolean) => {
      shown = [marks, pointed, jump];
      cssWidth = sheet.clientWidth;
      cssHeight = sheet.clientHeight;
      // A chart that changes size while its bars are travelling only bends their path.
      const atOnce = pace.current === 0 || (jump && !frameId);
      let left = Infinity;
      let right = -Infinity;
      for (const { x } of marks) {
        if (x < left) left = x;
        if (x > right) right = x;
      }
      const span = Math.max(1, right - left);
      const seen = new Set<string>();
      for (const mark of marks) {
        seen.add(mark.key);
        const dim = pointed !== undefined && !pointed.has(mark.key);
        const to = [mark.x, mark.y, mark.w, mark.h, dim ? (mark.under ? 0 : FAINT) : 1];
        const wants = colourOf(mark);
        const wait = STAGGER * ((mark.x - left) / span);
        const bar = live.get(mark.key);
        if (atOnce)
          live.set(mark.key, {
            at: [...to],
            speed: still(),
            to,
            colour: [wants[0], wants[1], wants[2]],
            wants,
            wait: 0,
            settled: true,
          });
        else if (bar) {
          const moved = bar.to.some((n, i) => i < 4 && Math.abs(n - to[i]) > 1);
          const changed =
            bar.gone ||
            bar.to[0] !== to[0] ||
            bar.to[1] !== to[1] ||
            bar.to[2] !== to[2] ||
            bar.to[3] !== to[3] ||
            bar.to[4] !== to[4] ||
            bar.wants[0] !== wants[0] ||
            bar.wants[1] !== wants[1] ||
            bar.wants[2] !== wants[2];
          bar.to = to;
          bar.wants = wants;
          bar.gone = false;
          bar.wait = moved ? wait : 0;
          if (changed) bar.settled = false;
        } else
          live.set(mark.key, {
            at: [mark.x, mark.y + mark.h, mark.w, 0, 1],
            speed: still(),
            to,
            colour: [wants[0], wants[1], wants[2]],
            wants,
            wait,
            settled: false,
          });
      }
      // Bars with no place in this answer sink where they stand.
      for (const [key, bar] of live) {
        if (seen.has(key)) continue;
        if (atOnce) live.delete(key);
        else if (!bar.gone) {
          bar.gone = true;
          bar.wait = 0;
          bar.settled = false;
          bar.to = [bar.to[0], bar.to[1] + bar.to[3], bar.to[2], 0, 0];
        }
      }
      if (atOnce) {
        cancelAnimationFrame(frameId);
        frameId = 0;
        draw(true);
      } else if (!frameId) {
        last = performance.now();
        frameId = requestAnimationFrame(frame);
      }
    };
    engine.current = { show };

    // A new theme or text size changes the colours without changing the bars.
    const themes = new MutationObserver(() => {
      tones.clear();
      if (shown) show(shown[0], shown[1], true);
    });
    themes.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style', 'data-theme', 'data-palette', 'data-accent'],
    });
    return () => {
      resizeObserver?.disconnect();
      themes.disconnect();
      cancelAnimationFrame(frameId);
      probe.remove();
      engine.current = null;
    };
  }, []);

  const show = useCallback(
    (marks: Mark[], pointed: ReadonlySet<string> | undefined, jump: boolean) =>
      engine.current?.show(marks, pointed, jump),
    [],
  );
  return { canvas, show };
}
