import { describe, expect, it } from 'vitest';
import { linearWeight, policies, simulate, type Scenario } from './exam-priority';

const scenario: Scenario = {
  gap: 2,
  shared: 16,
  budget: 4,
  missed: true,
  established: false,
  seed: 23,
};

describe('two-paper scheduling simulation', () => {
  it('uses the same linear scale for the first paper and both second paper dates', () => {
    expect(linearWeight(7)).toBeCloseTo(11 / 18);
    expect(linearWeight(9)).toBeCloseTo(9 / 18);
    expect(linearWeight(17)).toBeCloseTo(1 / 18);
  });

  it.each(policies)('replays %s with the same answers and respects missed days', (policy) => {
    const run = simulate(scenario, 'expectedMarks', policy);
    expect(simulate(scenario, 'expectedMarks', policy)).toEqual(run);
    expect(run.reviews).toBeGreaterThan(0);
    expect(run.reviews).toBeLessThanOrEqual(6 * scenario.budget);
    for (const paper of [run.paper1, run.paper2]) {
      expect(paper.expectedMarks).toBeGreaterThan(0);
      expect(paper.expectedMarks).toBeLessThanOrEqual(1);
      expect(Number.isInteger(paper.securedTopics * 32)).toBe(true);
    }
  });

  it('does not allow later study to change the first exam result', () => {
    const short = simulate(scenario, 'securedTopics', 'earliest');
    const long = simulate({ ...scenario, gap: 10 }, 'securedTopics', 'earliest');
    expect(long.paper1).toEqual(short.paper1);
    expect(long.reviews).toBeGreaterThan(short.reviews);
  });

  it('carries shared memory across exams without granting a free review', () => {
    const untouched = { ...scenario, shared: 32, budget: 0 };
    const baseline = simulate(untouched, 'expectedMarks', 'earliest');
    expect(baseline.reviews).toBe(0);
    expect(baseline.paper2.expectedMarks).toBeLessThan(baseline.paper1.expectedMarks);
    for (const policy of policies) {
      expect(simulate(untouched, 'securedTopics', policy)).toEqual(baseline);
    }
  });
});
