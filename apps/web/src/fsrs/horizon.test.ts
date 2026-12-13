import { modelOf } from '@lacuna/core/fsrs/fsrs';
import { describe, it, expect } from 'vitest';
import {
  cardExamHorizon,
  cardSchedulingHorizon,
  schedulingHorizon,
} from '@lacuna/core/fsrs/horizon';
import { studyPool } from '@lacuna/core/fsrs/eligibility';
import {
  isObjectiveComplete,
  progressValue,
  scoreCard,
  makeObjectiveContext,
} from '@lacuna/core/fsrs/objective';
import { makeSessionContext, selectNext, sessionComplete } from '@lacuna/core/fsrs/session';
import { defaultFsrsParameters, FSRS_VERSION, MS_PER_DAY } from '@lacuna/core/fsrs/params';
import type { Card, LegacyDeckRecord } from '@lacuna/core/db/types';

function makeDeck(overrides: Partial<LegacyDeckRecord> = {}): LegacyDeckRecord {
  return {
    id: 'd1',
    name: 'LegacyDeckRecord',
    examDate: Date.now() + 5 * MS_PER_DAY,
    createdAt: Date.now(),
    fsrsVersion: FSRS_VERSION,
    fsrsParameters: defaultFsrsParameters(),
    examObjective: 'expectedMarks',
    ...overrides,
  };
}

const initialMemory = modelOf(defaultFsrsParameters()).step({
  memoryState: null,
  rating: 3,
  elapsedDays: 0,
});

function makeCard(overrides: Partial<Card> = {}): Card {
  return {
    id: 'c1',
    conceptId: 'concept-c1',
    deckId: 'd1',
    schedulingUnitId: 'd1',
    type: 'front_back',
    front: 'q',
    back: 'a',
    ...initialMemory,
    lastReviewed: Date.now(),
    reps: 1,
    lapses: 0,
    state: 2,
    due: Date.now() + MS_PER_DAY,
    scheduledDays: 1,
    learningSteps: 0,
    history: [],
    createdAt: Date.now(),
    updatedAt: 1,
    ...overrides,
  };
}

describe('schedulingHorizon', () => {
  it('evaluates current retention at the exact deadline', () => {
    const now = 1_000_000_000_000;
    expect(schedulingHorizon(makeDeck({ examDate: now }), now)).toBe(now);
  });
  it('targets the exam date while it is in the future', () => {
    const now = Date.now();
    const examDate = now + 3 * MS_PER_DAY;
    expect(schedulingHorizon(makeDeck({ examDate }), now)).toBe(examDate);
  });

  it('evaluates current retention once the exam has passed or has no date', () => {
    const now = Date.now();
    const passed = makeDeck({ examDate: now - 10 * MS_PER_DAY });
    const steady = makeDeck({ examDate: undefined });
    expect(schedulingHorizon(passed, now)).toBe(now);
    expect(schedulingHorizon(steady, now)).toBe(now);
    expect(cardExamHorizon(makeCard(), passed, undefined, now)).toBeNull();
    expect(cardExamHorizon(makeCard(), steady, undefined, now)).toBeNull();
  });

  it('does not pin progress to 100% after the exam passes (no bogus mastery)', () => {
    const now = Date.now();
    // A card last reviewed two days ago, with modest stability, decays by now
    // rather than reading as fully retained.
    const deck = makeDeck({ examDate: now - 2 * MS_PER_DAY });
    const card = makeCard({ lastReviewed: now - 2 * MS_PER_DAY });
    const value = progressValue([card], deck, now);
    expect(Number.isNaN(value)).toBe(false);
    expect(value).toBeLessThan(1);
    expect(value).toBeGreaterThan(0);
  });
});

describe('cardSchedulingHorizon', () => {
  it('uses the card exam date resolved from its primary lesson', () => {
    const now = Date.now();
    const lessonExamDate = now + 2 * MS_PER_DAY;
    const deck = makeDeck({ examDate: now + 30 * MS_PER_DAY });
    const card = makeCard({ primaryLessonId: 'lesson1' });
    const examDateContext = {
      courseExamDate: deck.examDate,
      lessonsById: new Map([
        [
          'lesson1',
          {
            id: 'lesson1',
            courseId: 'course1',
            name: 'Lesson',
            orderIndex: 0,
            createdAt: now,
            updatedAt: now,
            isExtension: false,
            examDate: lessonExamDate,
          },
        ],
      ]),
      courseAssessments: [],
    };

    expect(cardSchedulingHorizon(card, deck, examDateContext, now)).toBe(lessonExamDate);
  });

  it('falls through an expired lesson date to the course default', () => {
    const now = Date.now();
    const deck = makeDeck({ examDate: now + 30 * MS_PER_DAY });
    const card = makeCard({ primaryLessonId: 'lesson1' });
    const examDateContext = {
      courseExamDate: deck.examDate,
      lessonsById: new Map([
        [
          'lesson1',
          {
            id: 'lesson1',
            courseId: 'course1',
            name: 'Lesson',
            orderIndex: 0,
            createdAt: now,
            updatedAt: now,
            isExtension: false,
            examDate: now - MS_PER_DAY,
          },
        ],
      ]),
      courseAssessments: [],
    };

    expect(cardSchedulingHorizon(card, deck, examDateContext, now)).toBe(deck.examDate);
  });
});

describe('archived decks', () => {
  it('are withdrawn from the study pool entirely', () => {
    const now = Date.now();
    const cards = [makeCard({ id: 'a' }), makeCard({ id: 'b' })];
    expect(studyPool(cards, makeDeck(), now)).toHaveLength(2);
    expect(studyPool(cards, makeDeck({ archived: true }), now)).toHaveLength(0);
  });

  it('still report progress for their retained cards', () => {
    const now = Date.now();
    const card = makeCard({ stability: 50, lastReviewed: now });
    const value = progressValue([card], makeDeck({ archived: true }), now);
    expect(Number.isNaN(value)).toBe(false);
    expect(value).toBeGreaterThan(0);
  });
});

describe('steady retention scheduling (no upcoming exam)', () => {
  it('excludes non-due reviewed cards from studyPool while admitting due and capped new cards', () => {
    const now = 1_000_000_000_000;
    const steady = makeDeck({ examDate: undefined, newCardsPerDay: 1 });
    const passed = makeDeck({ examDate: now - MS_PER_DAY, newCardsPerDay: 1 });
    const notDue = makeCard({ id: 'not-due', state: 2, due: now + 5 * MS_PER_DAY });
    const due = makeCard({ id: 'due', state: 2, due: now - 1_000 });
    const newFirst = makeCard({
      id: 'new-1',
      state: 0,
      due: null,
      lastReviewed: null,
      stability: null,
      stabilityFast: null,
      difficulty: null,
      reps: 0,
      createdAt: now - 2_000,
    });
    const newSecond = makeCard({
      id: 'new-2',
      state: 0,
      due: null,
      lastReviewed: null,
      stability: null,
      stabilityFast: null,
      difficulty: null,
      reps: 0,
      createdAt: now - 1_000,
    });

    for (const deck of [steady, passed]) {
      const ids = studyPool([notDue, due, newFirst, newSecond], deck, now).map((c) => c.id);
      expect(ids).toEqual(['due', 'new-1']);
    }
  });

  it('orders due reviews before new cards, lowest current retrievability first', () => {
    const now = 1_000_000_000_000;
    const steady = makeDeck({ examDate: undefined });
    const oc = makeObjectiveContext(steady);
    const weakerDue = makeCard({
      id: 'weaker-due',
      state: 2,
      due: now - MS_PER_DAY,
      lastReviewed: now - 15 * MS_PER_DAY,
    });
    const strongerDue = makeCard({
      id: 'stronger-due',
      state: 2,
      due: now - 1_000,
      lastReviewed: now - 2 * MS_PER_DAY,
    });
    const fresh = makeCard({
      id: 'fresh',
      state: 0,
      due: null,
      lastReviewed: null,
      stability: null,
      stabilityFast: null,
      difficulty: null,
      reps: 0,
    });

    expect(scoreCard(weakerDue, oc, now)).toBeGreaterThan(scoreCard(strongerDue, oc, now));
    expect(scoreCard(strongerDue, oc, now)).toBeGreaterThan(scoreCard(fresh, oc, now));

    const ctx = makeSessionContext([steady], 'objective', [fresh, strongerDue, weakerDue]);
    expect(selectNext([fresh, strongerDue, weakerDue], ctx, new Map(), now)?.id).toBe('weaker-due');
    expect(selectNext([fresh, strongerDue], ctx, new Map(), now)?.id).toBe('stronger-due');
    expect(selectNext([fresh], ctx, new Map(), now)?.id).toBe('fresh');
  });

  it('compares due cards directly across multiple steady units and keeps due ahead of new', () => {
    const now = 1_000_000_000_000;
    const first = makeDeck({ id: 'd1', examDate: undefined });
    const second = makeDeck({ id: 'd2', examDate: undefined });
    const d1New = makeCard({
      id: 'd1-new',
      deckId: 'd1',
      schedulingUnitId: 'd1',
      state: 0,
      due: null,
      lastReviewed: null,
      stability: null,
      stabilityFast: null,
      difficulty: null,
      reps: 0,
    });
    const d1StrongerDue = makeCard({
      id: 'd1-due',
      deckId: 'd1',
      schedulingUnitId: 'd1',
      state: 2,
      due: now - 1_000,
      lastReviewed: now - 2 * MS_PER_DAY,
    });
    const d2WeakerDue = makeCard({
      id: 'd2-due',
      deckId: 'd2',
      schedulingUnitId: 'd2',
      state: 2,
      due: now - MS_PER_DAY,
      lastReviewed: now - 20 * MS_PER_DAY,
    });
    const cards = [d1New, d1StrongerDue, d2WeakerDue];
    const ctx = makeSessionContext([first, second], 'objective', cards);
    expect(selectNext(cards, ctx, new Map(), now)?.id).toBe('d2-due');
  });

  it('completes steady sessions once no cards are new or due', () => {
    const now = 1_000_000_000_000;
    const steady = makeDeck({ examDate: undefined });
    const oc = makeObjectiveContext(steady);
    const notDue = makeCard({
      id: 'not-due',
      state: 2,
      due: now + 3 * MS_PER_DAY,
      lastReviewed: now - MS_PER_DAY,
    });
    expect(isObjectiveComplete([notDue], oc, now)).toBe(true);
    const ctx = makeSessionContext([steady], 'objective', [notDue]);
    expect(sessionComplete([notDue], ctx, now)).toBe(true);
  });
});
