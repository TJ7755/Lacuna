/**
 * Bars stand up from nothing, as they do when a card is made. Only the ones in view move, so a
 * long course opens as quickly as a short one.
 */
export function sprout(root: Element | null | undefined, m: number, delay = 0): void {
  if (!m || !root || typeof root.animate !== 'function') return;
  const bars = [...root.querySelectorAll<HTMLElement>('.card-strip')]
    .filter((strip) => {
      const { top, bottom } = strip.getBoundingClientRect();
      return bottom > 0 && top < window.innerHeight;
    })
    .flatMap((strip) => [...strip.querySelectorAll<HTMLElement>('i')]);
  bars.forEach((bar, index) =>
    bar.animate([{ transform: 'scaleY(0)' }, { transform: bar.style.transform || 'none' }], {
      duration: 500 * m,
      delay: (delay + (110 * index) / bars.length) * m,
      easing: 'linear(0, .3 10%, .8 23%, 1.06 35%, 1.1 43%, 1.04 58%, .985 74%, 1)',
      fill: 'backwards',
    }),
  );
}
