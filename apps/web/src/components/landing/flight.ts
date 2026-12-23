// The landing page's bars: the same hundred all the way down, carried from section to section by the scroll.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { clamp, mix, smooth, WAYS, type Box, type Way } from './ways';

export interface Bar {
  x: number;
  y: number;
  w: number;
  h: number;
  tone: string;
  cut?: Cut;
}
/** How far a bar's corners stand below its box: top left, top right, bottom left, bottom right. It lets bars side by side make a smooth curve. */
type Cut = [number, number, number, number];
const SQUARE: Cut = [0, 0, 0, 0];
export type Lay = (w: number, h: number, slot: HTMLElement) => Bar[];
/**
 * Where the bars stand in one section, inside its `[data-slot]`, and the way they travel to it. In a section that holds
 * still while the page scrolls (`[data-pin]`), `play` gives the arrangement for how far through it the reader is.
 * Bars that stand on the ground are `loose`: a passing pointer sets them swaying. A `tile` is the dark square of the app's icon, behind them.
 */
export interface Scene {
  id: string;
  lay: Lay;
  way?: keyof typeof WAYS | Way;
  /** Stays put while a long stretch of reading goes by, until the next section is close. */
  waits?: boolean;
  play?: (p: number) => Lay;
  loose?: boolean;
  tile?: boolean;
}
type RGB = [number, number, number];
interface Live {
  at: number[];
  v: number[];
  to: number[];
  rgb: RGB;
  want: RGB;
  wait: number;
  cut: Cut;
}
interface Stand {
  bars: Live[];
  w: number;
  h: number;
  lay?: Lay;
}

/** How far the sheet reaches past the window, so bars keep up with a fast scroll. */
const PAD = 320;

/**
 * Between two sections a bar's place is only a function of the scroll, so it can be stopped, reversed or
 * flung. Within a section each bar has its own spring, for whatever the reader does there.
 */
export function useFlight(scenes: Scene[], m: number) {
  const sheet = useRef<HTMLCanvasElement>(null),
    latest = useRef({ scenes, m }),
    wake = useRef<() => void>(undefined);
  latest.current = { scenes, m };
  useLayoutEffect(() => wake.current?.());
  useEffect(() => {
    const canvas = sheet.current!,
      page = canvas.closest<HTMLElement>('.landing-page')!,
      ink = canvas.getContext('2d'),
      probe = document.createElement('i'),
      dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (!ink || !dot) return;
    probe.hidden = true;
    page.append(probe);
    const tones = new Map<string, RGB>(),
      stands = new Map<string, Stand>();
    const tone = (css: string): RGB => {
      if (!tones.has(css)) {
        probe.style.color = css;
        dot.clearRect(0, 0, 1, 1);
        dot.fillStyle = getComputedStyle(probe).color;
        dot.fillRect(0, 0, 1, 1);
        const d = dot.getImageData(0, 0, 1, 1).data;
        tones.set(css, [d[0]!, d[1]!, d[2]!]);
      }
      return tones.get(css)!;
    };
    let raf = 0,
      last = 0;
    /** Brings one section's bars up to date. A new size is followed at once; a new arrangement is sprung to. */
    const stand = (scene: Scene, lay: Lay, slot: HTMLElement, w: number, h: number) => {
      const was = stands.get(scene.id);
      if (was && was.w === w && was.h === h && was.lay === lay) return was.bars;
      const to = lay(w, h, slot),
        still = latest.current.m === 0,
        sized = !!was && (was.w !== w || was.h !== h);
      const bars = to.map((b, j): Live => {
        const at = [b.x, b.y, b.w, b.h],
          old = was?.bars[j],
          want = tone(b.tone),
          cut = b.cut ?? SQUARE;
        // The first time, they stand up from the ground.
        if (!old)
          return {
            at: still || scene.id !== 'hero' ? at : [b.x, b.y + b.h, b.w, 0],
            v: [0, 0, 0, 0],
            to: at,
            rgb: want,
            want,
            cut,
            wait: still ? 0 : (0.11 * j) / to.length,
          };
        if (still || sized)
          return { ...old, cut, at, to: at, v: [0, 0, 0, 0], rgb: want, want, wait: 0 };
        const moved = at.some((n, i) => Math.abs(n - old.to[i]!) > 0.5);
        return { ...old, cut, to: at, want, wait: moved ? (0.11 * j) / to.length : old.wait };
      });
      stands.set(scene.id, { bars, w, h, lay });
      return bars;
    };
    const step = (bars: Live[], dt: number) => {
      let moving = false;
      for (const b of bars) {
        if (b.wait > 0) {
          b.wait -= dt;
          moving = true;
          continue;
        }
        let far = 0;
        for (let part = 0; part < 4; part++)
          for (let i = 0; i < 4; i++) {
            b.v[i]! += (((b.to[i]! - b.at[i]!) * 230 - b.v[i]! * 25.5) * dt) / 4;
            b.at[i]! += (b.v[i]! * dt) / 4;
          }
        for (let i = 0; i < 4; i++)
          far = Math.max(far, Math.abs(b.to[i]! - b.at[i]!) + Math.abs(b.v[i]!) * 0.03);
        const near = 1 - Math.exp(-dt * 12);
        let shade = 0;
        b.rgb = b.rgb.map((c, i) => {
          shade = Math.max(shade, Math.abs(b.want[i]! - c));
          return c + (b.want[i]! - c) * near;
        }) as RGB;
        if (far > 0.2 || shade > 1) moving = true;
        else {
          b.at = [...b.to];
          b.v = [0, 0, 0, 0];
          b.rgb = b.want;
        }
      }
      return moving;
    };
    /** Cards lying loose over the opening shrink into their own bars as the page leaves it. */
    const cards = [...page.querySelectorAll<HTMLElement>('[data-rider]')];
    let rode = -1,
      homes: { x: number; y: number; w: number; h: number }[] = [];
    const measure = () => {
      homes = cards.map((el) => {
        let x = 0,
          y = 0;
        for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) {
          x += e.offsetLeft;
          y += e.offsetTop;
        }
        return { x, y, w: el.offsetWidth, h: el.offsetHeight };
      });
      rode = -1;
    };
    const ride = (t: number, drawn: Box[]) => {
      if (t === rode) return;
      rode = t;
      cards.forEach((el, n) => {
        const home = homes[n]!,
          bar = drawn[Number(el.dataset.rider)],
          k = clamp(t * 1.75 - n * 0.11),
          e = smooth(k);
        el.style.visibility = k === 1 || !bar ? 'hidden' : '';
        if (!bar || k === 1) return;
        const lean = Number(el.dataset.lean) * (1 - e),
          across = e ** 1.5;
        el.style.pointerEvents = k > 0 ? 'none' : '';
        el.style.setProperty('--k', String(e));
        el.style.transform = `translate(${mix(0, bar.x + bar.w / 2 - home.x - home.w / 2, across)}px, ${mix(0, bar.y + bar.h / 2 - home.y - home.h / 2, e)}px) rotate(${lean}deg) scale(${mix(1, bar.w / home.w, e)}, ${mix(1, bar.h / home.h, e)})`;
      });
    };
    /** Running the pointer along bars at rest sets them swaying, more the faster it goes. */
    let resting: { x: number; y: number; bars: Live[]; slot: HTMLElement } | undefined,
      px = 0;
    const brush = (e: PointerEvent) => {
      const by = Math.min(60, Math.abs(e.clientX - px));
      px = e.clientX;
      if (!resting || by < 1 || e.pointerType === 'touch') return;
      const r = resting.slot.getBoundingClientRect();
      if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right)
        return;
      for (const b of resting.bars) {
        const near = 1 - Math.abs(r.left + b.at[0]! + b.at[2]! / 2 - e.clientX) / 70;
        if (near <= 0) continue;
        const push = by * 20 * smooth(near);
        b.v[1] = clamp(b.v[1]! - push, -1500, 1500);
        b.v[3] = clamp(b.v[3]! + push, -1500, 1500);
      }
      go();
    };
    const frame = (now: number) => {
      const { scenes, m } = latest.current,
        dt = m === 0 ? 1 : Math.min(0.034, (now - last) / 1000) / m,
        dpr = Math.min(2, devicePixelRatio),
        top = scrollY,
        vh = innerHeight,
        max = document.documentElement.scrollHeight - vh;
      last = now;
      const all = scenes.map((scene) => {
        const slot = page.querySelector<HTMLElement>(`[data-slot="${scene.id}"]`)!,
          r = slot.getBoundingClientRect(),
          y = r.top + top,
          pin = slot.closest<HTMLElement>('[data-pin]');
        const at = pin ? pin.getBoundingClientRect().top + top : 0,
          held = pin ? pin.offsetHeight - vh : 0,
          pinned = held > 1 && top >= at && top <= at + held;
        const lay = scene.play?.(m === 0 || held <= 1 ? 1 : clamp((top - at) / held)) ?? scene.lay;
        return {
          slot,
          scene,
          pinned,
          x: r.left,
          y,
          bars: stand(scene, lay, slot, r.width, r.height),
          from: held > 1 ? at - vh * 0.12 : y - vh * 0.55,
          until: held > 1 ? at + held + vh * 0.04 : y - vh * 0.08,
        };
      });
      all[0]!.from = -1;
      all[0]!.until = vh * 0.05;
      all.at(-1)!.from = Math.min(all.at(-1)!.from + vh * 0.12, max - 24);
      all.at(-1)!.until = Infinity;
      all.forEach((a, i) => {
        const next = all[i + 1];
        if (next)
          a.until = a.scene.waits
            ? Math.max(a.from, next.from - vh * 0.6)
            : Math.max(a.from, Math.min(a.until, next.from - vh * 0.35));
      });
      let i = all.length - 1;
      while (i > 0 && top < all[i]!.from) i--;
      const a = all[i]!,
        z = all[i + 1],
        t = z ? clamp((top - a.until) / Math.max(1, z.from - a.until)) : 0;
      let moving = false;
      for (const s of all) moving = step(s.bars, dt) || moving;

      const W = Math.round(canvas.clientWidth * dpr),
        H = Math.round((vh + 2 * PAD) * dpr),
        sky = top - PAD;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
        canvas.style.height = `${vh + 2 * PAD}px`;
      }
      // The sheet is part of the page, so bars at rest never drift from the words beside them. While a section holds still, so does the sheet.
      canvas.style.position = a.pinned ? 'fixed' : 'absolute';
      canvas.style.transform = `translateY(${a.pinned ? -PAD : sky}px)`;
      ink.clearRect(0, 0, W, H);
      const put = (x: number, y: number, w: number, h: number, rgb: RGB, cut = SQUARE) => {
        const top = (y - sky) * dpr;
        if (h <= 0 || top > H || top + h * dpr < 0) return;
        ink.fillStyle = `rgb(${rgb.map(Math.round).join(' ')})`;
        if (cut.every((c) => Math.abs(c) < 0.05)) {
          ink.fillRect(x * dpr, top, Math.max(0.5, w * dpr), h * dpr);
          return;
        }
        ink.beginPath();
        ink.moveTo(x * dpr, top + cut[0] * dpr);
        ink.lineTo((x + w) * dpr, top + cut[1] * dpr);
        ink.lineTo((x + w) * dpr, top + (h + cut[3]) * dpr);
        ink.lineTo(x * dpr, top + (h + cut[2]) * dpr);
        ink.fill();
      };
      /** The icon's tile grows from its middle as the bars arrive, and goes as they leave. */
      const tile = (s: (typeof all)[number], k: number) => {
        if (!s.scene.tile || k <= 0) return;
        const full = s.slot.clientWidth,
          size = full * k;
        ink.fillStyle = '#0a0a0b';
        ink.beginPath();
        ink.roundRect(
          (s.x + (full - size) / 2) * dpr,
          (s.y + (full - size) / 2 - sky) * dpr,
          size * dpr,
          size * dpr,
          size * 0.1875 * dpr,
        );
        ink.fill();
      };
      // Paler on the way, so the words they pass behind stay easy to read.
      const paper = tone('hsl(var(--paper))');
      const whole = i === all.length - 1 && !moving;
      all.forEach((s, k) => {
        const here = String(m === 0 || (k === all.length - 1 ? whole : k === i && t === 0));
        if (s.slot.dataset.here !== here) s.slot.dataset.here = here;
      });
      const drawn: Box[] = [],
        N = a.bars.length,
        named = z?.scene.way ?? 'narrow',
        way: Way = typeof named === 'string' ? WAYS[named] : named;
      if (m === 0) for (const s of all) tile(s, 1);
      else {
        tile(a, 1 - smooth(clamp(t * 2.2)));
        if (z) tile(z, smooth(clamp((t - 0.4) / 0.5)));
      }
      if (m === 0) {
        for (const s of all.slice(0, -1))
          for (const b of s.bars)
            put(s.x + b.at[0]!, s.y + b.at[1]!, b.at[2]!, b.at[3]!, b.rgb, b.cut);
      } else if (!whole)
        a.bars.forEach((b, j) => {
          const to = z?.bars[j],
            start = { x: a.x + b.at[0]!, y: a.y + b.at[1]!, w: b.at[2]!, h: b.at[3]! };
          if (!to || t === 0) {
            drawn[j] = start;
            put(start.x, start.y, start.w, start.h, b.rgb, b.cut);
            return;
          }
          const p = (drawn[j] = way(
              t,
              j / N,
              start,
              { x: z!.x + to.at[0]!, y: z!.y + to.at[1]!, w: to.at[2]!, h: to.at[3]! },
              canvas.clientWidth,
            )),
            { pale, tint } = p as ReturnType<Way>;
          put(
            p.x,
            p.y,
            p.w,
            p.h,
            b.rgb.map((c, k) => mix(mix(c, to.rgb[k]!, tint), paper[k]!, pale)) as RGB,
            b.cut.map((c, k) => mix(c, to.cut[k]!, tint)) as Cut,
          );
        });
      if (m !== 0) ride(i === 0 ? t : 1, drawn);
      resting = m !== 0 && t === 0 && a.scene.loose ? a : undefined;
      raf = moving ? requestAnimationFrame(frame) : 0;
    };
    const go = () => {
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    wake.current = go;
    const sizes = new ResizeObserver(() => {
      measure();
      go();
    });
    measure();
    [page, ...page.querySelectorAll('[data-slot]')].forEach((el) => sizes.observe(el));
    const theme = new MutationObserver(() => {
      tones.clear();
      stands.forEach((s) => (s.lay = undefined));
      go();
    });
    theme.observe(document.documentElement, { attributeFilter: ['class'] });
    // Words change size when their typeface arrives, and some bars lie along words.
    const typeset = () => {
      stands.forEach((s) => (s.lay = undefined));
      measure();
      go();
    };
    document.fonts.addEventListener('loadingdone', typeset);
    addEventListener('scroll', go, { passive: true });
    addEventListener('resize', go);
    addEventListener('pointermove', brush, { passive: true });
    go();
    return () => {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      theme.disconnect();
      probe.remove();
      removeEventListener('scroll', go);
      removeEventListener('resize', go);
      removeEventListener('pointermove', brush);
      document.fonts.removeEventListener('loadingdone', typeset);
    };
  }, []);
  return sheet;
}
