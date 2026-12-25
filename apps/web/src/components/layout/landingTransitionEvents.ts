import { getMotionMultiplier } from '../../state/motionSpeed';

// The overlay survives route navigation. Grow from the clicked link, navigate
// once covered, then lift a single accent surface to reveal the dashboard.
export const BEGIN_EVENT = 'lacuna:landing-transition';
export const COVERED_EVENT = 'lacuna:landing-covered';
export const RELEASE_EVENT = 'lacuna:study-reveal';
export const STUDY_EXIT_EVENT = 'lacuna:study-exit';
export const ARRIVAL_KEY = 'lacuna.landingArrival';

export interface LandingTransitionAppearance {
  colour: string;
  radius: string;
}

export interface LandingTransitionDetail extends LandingTransitionAppearance {
  rect: DOMRect;
  paper?: string;
  navigate?: () => void;
  cancel?: () => void;
}

export function beginLandingTransition(
  rect: DOMRect,
  appearance: LandingTransitionAppearance,
): void {
  sessionStorage.setItem(ARRIVAL_KEY, '1');
  window.dispatchEvent(new CustomEvent(BEGIN_EVENT, { detail: { rect, ...appearance } }));
}

/** The route boundary can skip its fade while the solid launch cover is present. */
export function hasLandingArrival(): boolean {
  return sessionStorage.getItem(ARRIVAL_KEY) !== null;
}

/** One-shot check for the arrival flag set by beginLandingTransition. */
export function consumeLandingArrival(): boolean {
  const arrived = hasLandingArrival();
  if (arrived) sessionStorage.removeItem(ARRIVAL_KEY);
  return arrived;
}

export function beginStudyTransition(
  rect: DOMRect,
  appearance: LandingTransitionAppearance & { paper: string },
  navigate: () => void,
  cancel?: () => void,
): void {
  if (getMotionMultiplier() === 0) {
    navigate();
    return;
  }
  sessionStorage.setItem(ARRIVAL_KEY, 'study');
  window.dispatchEvent(
    new CustomEvent(BEGIN_EVENT, { detail: { rect, ...appearance, navigate, cancel } }),
  );
}

export function releaseStudyCover(): void {
  if (sessionStorage.getItem(ARRIVAL_KEY) !== 'study') return;
  sessionStorage.removeItem(ARRIVAL_KEY);
  window.dispatchEvent(new Event(RELEASE_EVENT));
}
