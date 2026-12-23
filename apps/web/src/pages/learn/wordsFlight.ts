type Words = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
type Bar = Pick<DOMRect, 'left' | 'width' | 'bottom'>;

const STEPS = 12;
export const FLIGHT_MS = 300;

/** The words on screen, which can be narrower than the element that holds them. */
export function wordsBox(element: HTMLElement): DOMRect {
  const range = document.createRange();
  range.selectNodeContents(element);
  const words = range.getBoundingClientRect();
  return words.width > 0 ? words : element.getBoundingClientRect();
}

/** Gathers the question into the foot of its bar, or lifts it away when it has none. */
export function flightPath(text: Words, bar: Bar | undefined): Keyframe[] {
  if (!bar)
    return [
      { transform: 'none', opacity: 1 },
      { transform: 'translateY(-24px)', opacity: 0 },
    ];
  const dx = bar.left + bar.width / 2 - (text.left + text.width / 2);
  const dy = bar.bottom - (text.top + text.height / 2);
  const end = Math.min(0.12, (2 * bar.width) / Math.max(1, text.width));
  return Array.from({ length: STEPS + 1 }, (_, index) => {
    const t = index / STEPS;
    const p = t * t * (3 - 2 * t);
    return {
      transform: `translate(${dx * p ** 1.5}px, ${dy * p}px) scale(${1 + (end - 1) * p})`,
      opacity: t > 0.75 ? 1 - (t - 0.75) * 3 : 1,
    };
  });
}
