// PROTOTYPE, throwaway. What the pages that open over a course have in common.
import type { ReactNode, RefObject } from 'react';

/** Pages that lie over whatever was there. Leaving goes back to it. */
export type SideKind =
  'share' | 'shared' | 'updates' | 'merge' | 'class' | 'bring' | 'lines' | 'help' | 'lost';
export type PageKeys = RefObject<((k: string) => boolean) | undefined>;

export const Head = ({ children, acts }: { children?: ReactNode; acts?: ReactNode }) => (
  <header>
    <h1>{children}</h1>
    {acts && <span className="acts">{acts}</span>}
  </header>
);
/** A name on the left edge, and its control on the edge every setting shares. */
export const Line = ({
  name,
  children,
  id,
}: {
  name: string;
  children: ReactNode;
  id?: string;
}) => (
  <div className="set" data-row={id}>
    <span className="what">{name}</span>
    <div className="how">{children}</div>
  </div>
);

const tint = (el: Element) => getComputedStyle(el).backgroundColor;
/**
 * Bars leave where they are and become something else made of the same bars: a link, a lesson, another course.
 * They set off from left to right, swing across late, and take the colour of where they land.
 */
export function stream(
  from: { r: DOMRect; colour: string }[],
  to: (i: number, n: number) => { r: DOMRect; colour: string },
  m: number,
  delay = 0,
) {
  if (!m) return;
  from.forEach(({ r, colour }, i) => {
    const end = to(i, from.length),
      el = document.createElement('i'),
      size = end.r;
    el.className = 'mote';
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, {
      left: `${size.left}px`,
      top: `${size.top}px`,
      width: `${size.width}px`,
      height: `${size.height}px`,
    });
    document.body.append(el);
    const dx = r.left - size.left,
      dy = r.top - size.top,
      sx = r.width / Math.max(0.5, size.width),
      sy = r.height / Math.max(0.5, size.height);
    const frames = Array.from({ length: 13 }, (_, k) => {
      const t = k / 12,
        p = t * t * (3 - 2 * t),
        late = p ** 1.6,
        w = sx + (1 - sx) * late,
        h = (sy + (1 - sy) * p) * (1 + 0.5 * Math.sin(Math.PI * p));
      return {
        transform: `translate(${dx * (1 - late)}px, ${dy * (1 - p)}px) scale(${w}, ${h})`,
        background: `color-mix(in oklab, ${colour} ${(1 - p) * 100}%, ${end.colour})`,
      };
    });
    void el
      .animate(frames, {
        duration: 440 * m,
        delay: (delay + (110 * i) / from.length) * m,
        fill: 'both',
      })
      .finished.finally(() => el.remove());
  });
}
export const barsIn = (root: Element | null | undefined) =>
  [...(root?.querySelectorAll<HTMLElement>('i') ?? [])].map((el) => ({
    r: el.getBoundingClientRect(),
    colour: tint(el),
  }));
/** Bars stand up from nothing, as they do when a card is made. */
export function sprout(root: Element | null | undefined, m: number, delay = 0) {
  if (!m) return;
  const bars = [...(root?.querySelectorAll<HTMLElement>('i') ?? [])];
  bars.forEach((el, i) =>
    el.animate([{ transform: 'scaleY(0)' }, { transform: el.style.transform || 'none' }], {
      duration: 500 * m,
      delay: (delay + (110 * i) / bars.length) * m,
      easing: 'linear(0, .3 10%, .8 23%, 1.06 35%, 1.1 43%, 1.04 58%, .985 74%, 1)',
      fill: 'backwards',
    }),
  );
}
export const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};
export const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
