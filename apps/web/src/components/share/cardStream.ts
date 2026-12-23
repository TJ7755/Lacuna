import './cardStream.css';

/** A place on screen that a bar leaves or lands on, with the colour it has there. */
export interface Spot {
  rect: DOMRect;
  colour: string;
}

/** The colour of a QR code's squares, in either theme. */
export const QR_INK = '#111111';
const MOST = 200;

/** The bars of a card strip, where they stand now. */
export function barSpots(root: Element | null): Spot[] {
  return [...(root?.querySelectorAll<HTMLElement>('i') ?? [])].map((bar) => ({
    rect: bar.getBoundingClientRect(),
    colour: getComputedStyle(bar).backgroundColor,
  }));
}

/** The dark squares of a QR code. Squares that touch, one above another, count as one bar. */
export function squareSpots(root: Element | null): Spot[] {
  const svg = root?.querySelector('svg');
  const path = [...(svg?.querySelectorAll('path') ?? [])].at(-1);
  const across = svg?.viewBox?.baseVal?.width;
  if (!svg || !path || !across) return [];
  const box = svg.getBoundingClientRect();
  const size = box.width / across;
  const cells = [...(path.getAttribute('d') ?? '').matchAll(/M\s*([\d.]+)[ ,]+([\d.]+)/g)]
    .map((match) => [Number(match[1]), Number(match[2])] as const)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const runs: { x: number; y: number; tall: number }[] = [];
  for (const [x, y] of cells) {
    const last = runs.at(-1);
    if (last?.x === x && last.y + last.tall === y) last.tall++;
    else runs.push({ x, y, tall: 1 });
  }
  return runs.map(({ x, y, tall }) => ({
    rect: new DOMRect(box.left + x * size, box.top + y * size, size, size * tall),
    colour: QR_INK,
  }));
}

const pick = <T>(list: T[], index: number, count: number): T =>
  list[Math.floor((index * list.length) / count)]!;

/**
 * Bars leave where they are and become something else made of bars. They set off from left to
 * right, swing across late, and take the colour of where they land.
 */
export function streamBars(from: Spot[], to: Spot[], m: number): void {
  if (!m || !from.length || !to.length) return;
  // Every square needs a card, so a small course sends some of its cards to more than one.
  const count = Math.min(MOST, Math.max(from.length, to.length));
  for (let index = 0; index < count; index++) {
    const start = pick(from, index, count);
    const end = pick(to, index, count);
    const mote = document.createElement('i');
    mote.className = 'card-mote';
    mote.setAttribute('aria-hidden', 'true');
    Object.assign(mote.style, {
      left: `${end.rect.left}px`,
      top: `${end.rect.top}px`,
      width: `${end.rect.width}px`,
      height: `${end.rect.height}px`,
    });
    document.body.append(mote);
    const dx = start.rect.left - end.rect.left;
    const dy = start.rect.top - end.rect.top;
    const sx = start.rect.width / Math.max(0.5, end.rect.width);
    const sy = start.rect.height / Math.max(0.5, end.rect.height);
    const frames = Array.from({ length: 13 }, (_, step) => {
      const t = step / 12;
      const p = t * t * (3 - 2 * t);
      const late = p ** 1.6;
      const wide = sx + (1 - sx) * late;
      const tall = (sy + (1 - sy) * p) * (1 + 0.5 * Math.sin(Math.PI * p));
      return {
        transform: `translate(${dx * (1 - late)}px, ${dy * (1 - p)}px) scale(${wide}, ${tall})`,
        background: `color-mix(in oklab, ${start.colour} ${(1 - p) * 100}%, ${end.colour})`,
      };
    });
    const flight = mote.animate(frames, {
      duration: 440 * m,
      delay: ((110 * index) / count) * m,
      fill: 'both',
    });
    const land = () => mote.remove();
    void flight.finished.then(land, land);
  }
}
