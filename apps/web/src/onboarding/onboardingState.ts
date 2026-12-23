import { storedString } from '../state/localSetting';
import { initialiseAdvancedDetailsForNewLearner } from '../state/advancedDetails';

// First-run onboarding (#816). Only a fresh install is marked pending, so existing learners
// never see it; reaching Home clears the mark.
const ONBOARDING_KEY = 'lacuna-onboarding';

export function markOnboardingPending(): void {
  try {
    initialiseAdvancedDetailsForNewLearner();
    storedString(ONBOARDING_KEY).write('pending');
  } catch {
    // Without storage the learner simply goes straight to Today.
  }
}

export function onboardingPending(): boolean {
  try {
    return storedString(ONBOARDING_KEY).read() === 'pending';
  } catch {
    return false;
  }
}

export function finishOnboarding(): void {
  try {
    storedString(ONBOARDING_KEY).write('done');
  } catch {
    // Best-effort, as above.
  }
}
