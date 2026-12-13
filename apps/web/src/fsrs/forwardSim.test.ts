import { describe, it, expect } from 'vitest';
import {
  expectedRAtExamIfReviewedNow,
  forgettingCurve,
  rAtExam,
  rAtExamIfReviewedNow,
  deltaR,
  simContext,
} from '@lacuna/core/fsrs/forwardSim';
import { applyReview, makeEngine, modelOf } from '@lacuna/core/fsrs/fsrs';
import { defaultFsrsParameters, MS_PER_DAY } from '@lacuna/core/fsrs/params';
import type { Card, Grade, LegacyDeckRecord } from '@lacuna/core/db/types';

const NOW = Date.UTC(2026, 6, 1, 12);

function makeDeck(partial: Partial<LegacyDeckRecord> = {}): LegacyDeckRecord {
  return {
    id: 'd1',
    name: 'Test deck',
    examDate: 0,
    createdAt: 0,
    fsrsVersion: 6,
    fsrsParameters: defaultFsrsParameters(),
    examObjective: 'expectedMarks',
    ...partial,
  };
}

function makeCard(partial: Partial<Card> = {}): Card {
  return {
    id: 'c1',
    conceptId: 'concept-c1',
    deckId: 'd1',
    schedulingUnitId: 'd1',
    type: 'front_back',
    front: '',
    back: '',
    stability: null,
    stabilityFast: null,
    difficulty: null,
    lastReviewed: null,
    reps: 0,
    lapses: 0,
    state: 0,
    due: null,
    scheduledDays: 0,
    learningSteps: 0,
    history: [],
    createdAt: 0,
    updatedAt: 0,
    ...partial,
  };
}

describe('FSRS-7 predictions', () => {
  const model = makeEngine(defaultFsrsParameters()).model;
  it('uses the upstream dual-trace reference values, including fractional days', () => {
    const state = { stability: 3.9221, stabilityFast: 3.13768, difficulty: 3.53072398 };
    expect(forgettingCurve(0.05, state, model)).toBeCloseTo(0.9611346211630858, 12);
    expect(forgettingCurve(7, state, model)).toBeCloseTo(0.8854090932694928, 12);
    expect(forgettingCurve(-1, state, model)).toBeCloseTo(0.99999, 12);
  });
  it('does not claim recall for opaque old-model memory', () => {
    const opaque = makeCard({ stability: 7, difficulty: 5, state: 2, lastReviewed: NOW });
    expect(rAtExam(opaque, NOW + MS_PER_DAY, NOW, model)).toBeNull();
    expect(rAtExam(makeCard(), NOW + MS_PER_DAY, NOW, model)).toBe(0);
  });
});

describe('deltaR', () => {
  it('new-card gain is its initial Good recall at the exam', () => {
    const deck = makeDeck({ examDate: NOW + 7 * MS_PER_DAY });
    const ctx = simContext(deck, makeEngine(deck.fsrsParameters));
    const card = makeCard();
    const now = NOW;
    expect(rAtExam(card, deck.examDate, now, ctx.model)).toBe(0);
    expect(deltaR(card, deck.examDate, now, ctx)).toBeCloseTo(0.8854090932694928, 12);
  });

  it('projects less marginal gain after stronger spaced-success histories', () => {
    const now = NOW + 30 * MS_PER_DAY;
    const deck = makeDeck({ examDate: now + 7 * MS_PER_DAY });
    const ctx = simContext(deck, makeEngine(deck.fsrsParameters));
    const model = modelOf(deck.fsrsParameters);
    const initial = model.step({ memoryState: null, rating: 3, elapsedDays: 0 });
    // Upstream model reference gains: Good now after 30 days, exam seven days later.
    const cases = [
      [0, 0.16239185445021476],
      [1, 0.1105003337316931],
      [10, 0.08459023947069833],
      [100, 0.05750853299116809],
    ];
    for (const [gap, expectedGoodGain] of cases) {
      const memory =
        gap === 0
          ? initial
          : model.step({
              memoryState: initial,
              rating: 3,
              elapsedDays: gap,
            });
      const card = makeCard({ ...memory, lastReviewed: NOW, state: 2, reps: gap === 0 ? 1 : 2 });
      expect(deltaR(card, deck.examDate, now, ctx, 3)).toBeCloseTo(expectedGoodGain, 12);
    }
  });

  it('weights reviewed-card deltaR by R(now) between Good and Again, while keeping Good for new and opaque cards', () => {
    const now = NOW + 30 * MS_PER_DAY;
    const deck = makeDeck({ examDate: now + 7 * MS_PER_DAY });
    const ctx = simContext(deck, makeEngine(deck.fsrsParameters));
    const memory = ctx.model.step({ memoryState: null, rating: 3, elapsedDays: 0 });
    const reviewed = makeCard({ ...memory, lastReviewed: NOW, state: 2, reps: 1 });

    const rNow = rAtExam(reviewed, now, now, ctx.model)!;
    const rPass = rAtExamIfReviewedNow(reviewed, 3, deck.examDate, now, ctx);
    const rFail = rAtExamIfReviewedNow(reviewed, 1, deck.examDate, now, ctx);
    const baseline = rAtExam(reviewed, deck.examDate, now, ctx.model)!;
    const expectedRecall = rNow * rPass + (1 - rNow) * rFail;
    expect(expectedRAtExamIfReviewedNow(reviewed, deck.examDate, now, ctx)).toBeCloseTo(
      expectedRecall,
      12,
    );

    expect(rNow).toBeGreaterThan(0);
    expect(rNow).toBeLessThan(1);
    expect(deltaR(reviewed, deck.examDate, now, ctx)).toBeCloseTo(expectedRecall - baseline, 12);
    expect(deltaR(reviewed, deck.examDate, now, ctx)).toBeLessThan(
      deltaR(reviewed, deck.examDate, now, ctx, 3),
    );

    const fresh = makeCard();
    expect(deltaR(fresh, deck.examDate, now, ctx)).toBe(
      rAtExamIfReviewedNow(fresh, 3, deck.examDate, now, ctx),
    );

    const opaque = makeCard({
      state: 2,
      stability: 7,
      stabilityFast: null,
      difficulty: 5,
      lastReviewed: NOW,
      reps: 1,
    });
    expect(deltaR(opaque, deck.examDate, now, ctx)).toBe(
      rAtExamIfReviewedNow(opaque, 3, deck.examDate, now, ctx),
    );
  });

  it('on exam day a review reaches the upstream recall ceiling', () => {
    const deck = makeDeck({ examDate: NOW + 5 * MS_PER_DAY });
    const ctx = simContext(deck, makeEngine(deck.fsrsParameters));
    const now = deck.examDate; // no time remaining
    const memory = ctx.model.step({ memoryState: null, rating: 3, elapsedDays: 0 });
    const card = makeCard({ ...memory, lastReviewed: NOW, state: 2 });
    expect(rAtExamIfReviewedNow(card, ctx.expectedGrade, deck.examDate, now, ctx)).toBeCloseTo(
      0.99999,
      12,
    );
  });

  it('matches full applyReview memory transitions across card states and grades without mutating engine fuzz', () => {
    const deck = makeDeck({ examDate: NOW + 30 * MS_PER_DAY });
    const ctx = simContext(deck, makeEngine(deck.fsrsParameters));
    const variants: Card[] = [
      makeCard({
        state: 0,
        stability: null,
        stabilityFast: null,
        difficulty: null,
        lastReviewed: null,
      }),
      makeCard({
        state: 1,
        stability: 2.3,
        stabilityFast: 1.8,
        difficulty: 5.2,
        lastReviewed: NOW - 600_000,
        reps: 1,
      }),
      makeCard({
        state: 2,
        stability: 10,
        stabilityFast: 8.5,
        difficulty: 5,
        lastReviewed: NOW - 2 * MS_PER_DAY,
        reps: 2,
      }),
      makeCard({
        state: 3,
        stability: 1.5,
        stabilityFast: 1.1,
        difficulty: 7.4,
        lastReviewed: NOW - 300_000,
        reps: 4,
        lapses: 1,
      }),
      makeCard({
        state: 2,
        stability: 10,
        stabilityFast: null,
        difficulty: 5,
        lastReviewed: NOW - 2 * MS_PER_DAY,
        reps: 2,
      }),
    ];

    for (const card of variants) {
      for (const grade of [1, 2, 3, 4] as Grade[]) {
        const expected = forgettingCurve(
          Math.max(deck.examDate - NOW, 0) / MS_PER_DAY,
          applyReview(makeEngine(deck.fsrsParameters), card, grade, NOW).memory,
          ctx.model,
        );
        expect(rAtExamIfReviewedNow(card, grade, deck.examDate, NOW, ctx)).toBe(expected);
      }
    }
  });
});
