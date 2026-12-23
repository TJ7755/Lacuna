// How marks move: out of the words that earned them, into their dot, and on into the question's bar.
import './markMotion.css';

type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

function makeDrop() {
  const drop = document.createElement('div');
  drop.className = 'mark-drop';
  drop.setAttribute('aria-hidden', 'true');
  document.body.append(drop);
  return drop;
}

/** A shape that leaves one place and becomes another. */
export function pour(
  from: Box,
  to: Box,
  m: number,
  delay = 0,
  colours = ['--positive', '--positive'],
) {
  if (m === 0) return;
  const drop = makeDrop();
  const dx = to.left + to.width / 2 - from.left - from.width / 2,
    dy = to.top + to.height / 2 - from.top - from.height / 2;
  const frames = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12,
      e = t * t * (3 - 2 * t),
      s = Math.min(1, t * 1.7),
      g = 1 - (1 - s) ** 2;
    const width = from.width + (to.width - from.width) * g,
      height = from.height + (to.height - from.height) * g + Math.sin(Math.PI * t) * 10;
    // Heads for its height first and swings across late, the same curve a graded question takes.
    return {
      left: `${from.left + from.width / 2 + dx * e ** 1.4 - width / 2}px`,
      top: `${from.top + from.height / 2 + dy * e - height / 2}px`,
      width: `${width}px`,
      height: `${height}px`,
      opacity: Math.min(1, 0.25 + t * 2.2),
      backgroundColor: `color-mix(in oklab, hsl(var(${colours[1]})) ${e * 100}%, hsl(var(${colours[0]})))`,
    };
  });
  void drop
    .animate(frames, { duration: 380 * m, delay: delay * m, fill: 'both' })
    .finished.finally(() => drop.remove());
}

/** A mark that buds off another won by the same words: it stretches out of the first, then lets go. */
export function bud(from: Box, to: Box, m: number) {
  if (m === 0) return;
  const drop = makeDrop();
  const ease = (t: number) => {
    const x = Math.min(1, Math.max(0, t));
    return x * x * (3 - 2 * x);
  };
  const frames = Array.from({ length: 17 }, (_, i) => {
    // The leading edge sets off first and the trailing edge follows, so the drop is one stretched body.
    const t = i / 16,
      lead = ease(t * 1.45),
      trail = ease((t - 0.31) * 1.45),
      a = from.top + (to.top - from.top) * lead,
      z = from.top + (to.top - from.top) * trail;
    const width = to.width * (1 - 0.42 * Math.sin(Math.PI * t));
    return {
      left: `${to.left + (from.left - to.left) * (1 - lead) + (to.width - width) / 2}px`,
      top: `${Math.min(a, z)}px`,
      width: `${width}px`,
      height: `${Math.abs(a - z) + to.height}px`,
      backgroundColor: 'hsl(var(--positive))',
    };
  });
  void drop
    .animate(frames, { duration: 400 * m, fill: 'both' })
    .finished.finally(() => drop.remove());
}

/** How full a mark is on screen right now, even part way through a breath. */
export const fullness = (bead: HTMLElement) => {
  const now = getComputedStyle(bead, '::before');
  return {
    scale: now.scale === 'none' ? 1 : Number.parseFloat(now.scale),
    colour: now.backgroundColor,
  };
};

/** Fills or empties a mark from wherever it is. `wait` holds it until something lands on it. */
export function fill(
  bead: HTMLElement,
  from: ReturnType<typeof fullness>,
  won: boolean,
  wait: boolean,
  m: number,
) {
  if (m === 0) return;
  const pseudoElement = '::before',
    green = getComputedStyle(bead, pseudoElement).backgroundColor;
  if (!won) {
    bead.animate(
      [
        { scale: from.scale, backgroundColor: from.colour },
        { scale: 0, backgroundColor: from.colour },
      ],
      { pseudoElement, duration: 220 * m, easing: 'cubic-bezier(.4, 0, .2, 1)' },
    );
    return;
  }
  if (wait) {
    bead.animate(
      [
        { scale: from.scale, backgroundColor: from.colour },
        { scale: from.scale, backgroundColor: from.colour, offset: 0.7 },
        { scale: 1, backgroundColor: green },
      ],
      { pseudoElement, duration: 380 * m },
    );
    bead.animate(
      { scale: [1, 1.3, 0.92, 1], offset: [0, 0.3, 0.6, 1] },
      { duration: 460 * m, delay: 320 * m, easing: 'ease-out' },
    );
    return;
  }
  // Nothing arrives, so the breath the mark was already drawing simply carries on until it is full.
  bead.animate(
    [
      { scale: from.scale, backgroundColor: from.colour },
      { scale: 1, backgroundColor: green },
    ],
    { pseudoElement, duration: 520 * m, easing: 'cubic-bezier(.45, .05, .25, 1)' },
  );
  bead.animate(
    {
      scale: [1, 1.14, 1],
      offset: [0, 0.55, 1],
      easing: ['cubic-bezier(.4, 0, .4, 1)', 'cubic-bezier(.3, 0, .2, 1)'],
    },
    { duration: 760 * m, delay: 120 * m },
  );
}
