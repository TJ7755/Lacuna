/** How far the words knock their bar, and the spring it settles on. */
const KNOCK_PX = 9;
const FREQUENCY = 21;
const DAMPING = 5.5;
const SETTLE_MS = 620;
const STEPS = 31;
/** The knock reaches the bars either side later and weaker. */
const REACH = [1, 0.34, 0.12];
const LAG_MS = 38;

/** A floating bar's height above its rest at each moment after a knock from below. */
function bobFrames(strength: number): Keyframe[] {
  return Array.from({ length: STEPS + 1 }, (_, index) => {
    const t = ((index / STEPS) * SETTLE_MS) / 1000;
    const rise = strength * KNOCK_PX * Math.exp(-DAMPING * t) * Math.sin(FREQUENCY * t);
    return { translate: `0 ${index === STEPS ? 0 : -rise.toFixed(2)}px` };
  });
}

/**
 * Words landing in a bar that keeps its height push it up, and it bobs to rest. Springs add up,
 * so a second knock joins the first instead of restarting it. A finished bar already springs up.
 */
export function bobBar(bar: HTMLElement | null, m: number) {
  if (!bar?.animate || m === 0 || bar.dataset.state === 'done') return;
  const bars = [...bar.parentElement!.children] as HTMLElement[];
  const at = bars.indexOf(bar);
  for (let away = 1 - REACH.length; away < REACH.length; away += 1)
    bars[at + away]?.animate(bobFrames(REACH[Math.abs(away)]), {
      duration: SETTLE_MS * m,
      delay: LAG_MS * Math.abs(away) * m,
      composite: 'add',
    });
}
