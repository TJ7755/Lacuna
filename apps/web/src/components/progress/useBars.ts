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
    let shown: Parameters<NonNullable<typeof engine.current>['show']> | undefined;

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
      const ratio = window.devicePixelRatio || 1;
      const width = Math.round(sheet.clientWidth * ratio);
      const height = Math.round(sheet.clientHeight * ratio);
      if (sheet.width !== width || sheet.height !== height) {
        sheet.width = width;
        sheet.height = height;
      }
      ink.clearRect(0, 0, width, height);
      for (const { at, colour } of live.values()) {
        const x = at[0] * ratio;
        const y = (at[1] + HEADROOM) * ratio;
        const w = at[2] * ratio;
        const h = at[3] * ratio;
        ink.fillStyle = `rgb(${Math.round(colour[0])} ${Math.round(colour[1])} ${Math.round(colour[2])} / ${at[4]})`;
        if (settled) {
          const left = Math.round(x);
          const top = Math.round(y);
          ink.fillRect(left, top, Math.max(1, Math.round(x + w) - left), Math.round(y + h) - top);
        } else ink.fillRect(x, y, Math.max(0.5, w), Math.max(0, h));
      }
    };

    const frame = (now: number) => {
      const step = Math.min(0.034, (now - last) / 1000) / (pace.current || 1);
      last = now;
      let moving = false;
      for (const [key, bar] of live) {
        if (bar.wait > 0) {
          bar.wait -= step;
          moving = true;
          continue;
        }
        for (let part = 0; part < 4; part++)
          for (let i = 0; i < 5; i++) {
            bar.speed[i] +=
              (((bar.to[i] - bar.at[i]) * STIFF - bar.speed[i] * (i === 4 ? FADE : DAMP)) * step) /
              4;
            bar.at[i] += (bar.speed[i] * step) / 4;
          }
        let far = 0;
        for (let i = 0; i < 5; i++)
          far = Math.max(
            far,
            (Math.abs(bar.to[i] - bar.at[i]) + Math.abs(bar.speed[i]) * 0.03) * (i === 4 ? 60 : 1),
          );
        bar.at[4] = Math.max(0, Math.min(1, bar.at[4]));
        const near = 1 - Math.exp(-step * 12);
        bar.colour = bar.colour.map((c, i) => c + (bar.wants[i] - c) * near) as Colour;
        if (far > 0.3) moving = true;
        else if (bar.gone) live.delete(key);
        else {
          bar.at = [...bar.to];
          bar.speed = still();
          bar.colour = bar.wants;
        }
      }
      draw(!moving);
      frameId = moving ? requestAnimationFrame(frame) : 0;
    };

    const show = (marks: Mark[], pointed: ReadonlySet<string> | undefined, jump: boolean) => {
      shown = [marks, pointed, jump];
      // A chart that changes size while its bars are travelling only bends their path.
      const atOnce = pace.current === 0 || (jump && !frameId);
      let left = Infinity;
      let right = -Infinity;
      for (const { x } of marks) {
        left = Math.min(left, x);
        right = Math.max(right, x);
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
          live.set(mark.key, { at: to, speed: still(), to, colour: wants, wants, wait: 0 });
        else if (bar) {
          const moved = bar.to.some((n, i) => i < 4 && Math.abs(n - to[i]) > 1);
          Object.assign(bar, { to, wants, gone: false, wait: moved ? wait : 0 });
        } else
          live.set(mark.key, {
            at: [mark.x, mark.y + mark.h, mark.w, 0, 1],
            speed: still(),
            to,
            colour: wants,
            wants,
            wait,
          });
      }
      // Bars with no place in this answer sink where they stand.
      for (const [key, bar] of live) {
        if (seen.has(key)) continue;
        if (atOnce) live.delete(key);
        else if (!bar.gone) {
          bar.gone = true;
          bar.wait = 0;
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
