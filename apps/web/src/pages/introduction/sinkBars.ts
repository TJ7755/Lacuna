const SINK_MS = 260;
const STAGGER_MS = 110;

/** The introduction's bars go back into the page, because its cards were never the learner's. */
export async function sinkBars(m: number): Promise<void> {
  const bars = [...document.querySelectorAll<HTMLElement>('.study-chart .card-strip i')];
  if (!m || !bars.length || !bars[0].animate) return;
  await Promise.allSettled(
    bars.map(
      (bar, index) =>
        bar.animate([{ transform: getComputedStyle(bar).transform }, { transform: 'scaleY(0)' }], {
          duration: SINK_MS * m,
          delay: ((STAGGER_MS * index) / bars.length) * m,
          easing: 'cubic-bezier(0.5, 0, 0.8, 0.4)',
          fill: 'both',
        }).finished,
    ),
  );
}
