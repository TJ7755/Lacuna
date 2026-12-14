import { describe, expect, it } from 'vitest';
import type { UserPerformance } from '@lacuna/core/db/types';
import {
  emptyPerformance,
  gradeFromMarks,
  gradeFromResponse,
  updatePerformance,
} from '@lacuna/core/fsrs/grading';

function performance(
  totalCorrectReviews: number,
  runningMeanResponseTime = 100,
  runningStdDevResponseTime = 0,
): UserPerformance {
  return {
    deckId: 'deck-1',
    runningMeanResponseTime,
    runningStdDevResponseTime,
    m2: 0,
    totalCorrectReviews,
  };
}

describe('gradeFromResponse', () => {
  it('always grades an incorrect response as Again', () => {
    expect(gradeFromResponse(false)).toBe(1);
    expect(gradeFromResponse(false, true)).toBe(1);
  });

  it('grades a correct unhinted response as Good and a hinted response as Hard', () => {
    expect(gradeFromResponse(true)).toBe(3);
    expect(gradeFromResponse(true, false)).toBe(3);
    expect(gradeFromResponse(true, true)).toBe(2);
  });
});

describe('gradeFromMarks', () => {
  it.each([
    { marksEarned: 4, marksAvailable: 4, selfCorrected: false, grade: 3 },
    { marksEarned: 4, marksAvailable: 4, selfCorrected: true, grade: 3 },
    { marksEarned: 3, marksAvailable: 4, selfCorrected: true, grade: 2 },
    { marksEarned: 1, marksAvailable: 4, selfCorrected: true, grade: 2 },
    { marksEarned: 3, marksAvailable: 4, selfCorrected: false, grade: 1 },
    { marksEarned: 0, marksAvailable: 4, selfCorrected: true, grade: 1 },
  ])(
    'maps $marksEarned/$marksAvailable marks (selfCorrected=$selfCorrected) to grade $grade',
    ({ marksEarned, marksAvailable, selfCorrected, grade }) => {
      expect(gradeFromMarks(marksEarned, marksAvailable, selfCorrected)).toBe(grade);
    },
  );

  it.each([
    [Number.NaN, 4],
    [4, Number.NaN],
    [1, 0],
    [1, -1],
    [-1, 4],
    [5, 4],
  ])('grades invalid marks %s/%s as Again', (marksEarned, marksAvailable) => {
    expect(gradeFromMarks(marksEarned, marksAvailable, true)).toBe(1);
  });
});

describe('emptyPerformance', () => {
  it('creates an empty profile for the requested deck', () => {
    expect(emptyPerformance('deck-1')).toEqual({
      deckId: 'deck-1',
      runningMeanResponseTime: 0,
      runningStdDevResponseTime: 0,
      m2: 0,
      totalCorrectReviews: 0,
    });
  });
});

describe('updatePerformance', () => {
  it('records the first observation with zero variance', () => {
    expect(updatePerformance(emptyPerformance('deck-1'), 6)).toEqual({
      deckId: 'deck-1',
      runningMeanResponseTime: 6,
      runningStdDevResponseTime: 0,
      m2: 0,
      totalCorrectReviews: 1,
    });
  });

  it('updates the population mean, variance aggregate, and standard deviation', () => {
    const result = [2, 4, 4, 4, 5, 5, 7, 9].reduce(updatePerformance, emptyPerformance('deck-1'));

    expect(result).toEqual({
      deckId: 'deck-1',
      runningMeanResponseTime: 5,
      runningStdDevResponseTime: 2,
      m2: 32,
      totalCorrectReviews: 8,
    });
  });

  it('returns a new profile without mutating the input', () => {
    const original = performance(1, 4, 0);
    const snapshot = { ...original };

    const result = updatePerformance(original, 8);

    expect(result).not.toBe(original);
    expect(original).toEqual(snapshot);
    expect(result.runningMeanResponseTime).toBe(6);
    expect(result.m2).toBe(8);
    expect(result.runningStdDevResponseTime).toBe(2);
    expect(result.totalCorrectReviews).toBe(2);
  });

  it('clamps extreme idle response times at 120 seconds', () => {
    const result = updatePerformance(emptyPerformance('deck-1'), 2008.3);
    expect(result.runningMeanResponseTime).toBe(120);
    expect(result.totalCorrectReviews).toBe(1);
  });
});
