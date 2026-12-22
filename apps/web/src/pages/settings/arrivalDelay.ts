/** Longest stagger, so a long page never leaves later cards waiting. */
const MAX_STAGGER_STEPS = 8;

/** How far each card's arrival is delayed behind the one before it, in seconds. */
const ARRIVAL_STEP = 0.04;

export function arrivalDelay(index: number, multiplier: number): number {
  return Math.min(index, MAX_STAGGER_STEPS) * ARRIVAL_STEP * multiplier;
}
