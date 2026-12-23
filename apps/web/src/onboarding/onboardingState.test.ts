import { beforeEach, describe, expect, it } from 'vitest';
import { finishOnboarding, markOnboardingPending, onboardingPending } from './onboardingState';

describe('onboarding state', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('leaves existing learners out of onboarding', () => {
    expect(onboardingPending()).toBe(false);
  });

  it('starts a fresh learner with plain details and keeps that choice after onboarding', () => {
    markOnboardingPending();
    expect(localStorage.getItem('lacuna.advancedDetails')).toBe('false');
    finishOnboarding();
    expect(localStorage.getItem('lacuna.advancedDetails')).toBe('false');
  });

  it('preserves an explicit details choice when first-run initialisation repeats', () => {
    localStorage.setItem('lacuna.advancedDetails', 'true');
    markOnboardingPending();
    expect(localStorage.getItem('lacuna.advancedDetails')).toBe('true');
  });
});
