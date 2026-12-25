// Multi-unit study-session engine.
//
// A Learn session may study a single deck (the classic per-deck route), every
// deck at once (the global "Today" session), or a course/lesson scope (course-
// architecture migration). All cases run through here so the scheduler ordering
// and predicted recall stay derived from each unit's exam objective (see
// objective.ts) and from the eligibility rules (see eligibility.ts).
//
// Equal scores use session-scoped random ranks when initial cards are captured.
// Upcoming exam dates order eligible work first. Within a deadline, each card is
// scored by its unit's objective, with scores normalised across multiple units.
//
// A "unit" is anything satisfying SchedulerConfig (a Deck or a Course) paired with
// a SessionUnitScope describing which cards belong to it: a deck's own cards, a
// lesson's cards (primaryLessonId match, plus any cards linked in via
// LessonCardLink), or a whole course's cards (courseId match).

import {
  makeObjectiveContext,
  isObjectiveComplete,
  progressValue,
  scoreCard,
  type ObjectiveContext,
} from '@lacuna/core/fsrs/objective';
import { selectNextCard, type CooldownMap } from '@lacuna/core/fsrs/cooldown';
import { studyPool, availableCards, dueCards, isAvailable } from '@lacuna/core/fsrs/eligibility';
import { cardSchedulingHorizons } from '@lacuna/core/fsrs/horizon';
import {
  courseBudgetedStudyPool,
  courseNewCardBudget,
  type CourseNewCardBudget,
} from '@lacuna/core/fsrs/courseNewCardBudget';
import { cramScore } from '@lacuna/core/fsrs/cram';
import {
  isUpcomingExamDate,
  resolveCardExamDates,
  type ExamDateContext,
} from '@lacuna/core/fsrs/examDate';
import { daysUntil } from '@lacuna/core/utils/datetime';
import type { Card, SchedulerConfig, SchedulingUnitRecord } from '@lacuna/core/db/types';

/** Due review uses objective ordering but finishes when no scheduled reviews are due. */
export type SessionMode = 'objective' | 'cram' | 'due';

/**
 * Which cards belong to a session unit, and the key under which its context is
 * stored in {@link SessionContext.decks}.
 *  - `scheduling-unit`: cards owned by an explicit scheduling-unit projection.
 *  - `course`: every card in the course — cards with a matching courseId.
 *  - `lesson`: a single lesson's cards — primaryLessonId match, plus any cards
 *    linked in from elsewhere via LessonCardLink (see db/types.ts).
 */
type SessionUnitScope =
  | { kind: 'scheduling-unit'; schedulingUnitId: string }
  | { kind: 'course'; courseId: string }
  | { kind: 'lesson'; courseId: string; lessonId: string; linkedCardIds: ReadonlySet<string> };

/** A unit to study: its scheduling config (Deck or Course) plus its card scope. */
export interface SessionUnit {
  config: SchedulerConfig;
  scope: SessionUnitScope;
  /** Per-card course exam dates. Omitted for legacy Deck scheduling. */
  examDateContext?: ExamDateContext;
}

function unitKey(scope: SessionUnitScope): string {
  switch (scope.kind) {
    case 'scheduling-unit':
      return scope.schedulingUnitId;
    case 'course':
      return scope.courseId;
    case 'lesson':
      return scope.lessonId;
  }
}

/** Per-unit scoring context held for the life of a session. */
interface SessionDeckContext {
  /** The unit's scheduling config — a Deck (deck scope) or a Course (lesson/course scope). */
  deck: SchedulerConfig;
  scope: SessionUnitScope;
  oc: ObjectiveContext;
}

/** A whole session's unit contexts, keyed by {@link unitKey}. */
export interface SessionContext {
  decks: Map<string, SessionDeckContext>;
  /** Ordering mode for the session. Defaults to the unit objective. */
  mode: SessionMode;
  /** Random ranks captured once; lookahead and repeated selection must not reshuffle ties. */
  tieBreakRanks?: ReadonlyMap<string, number>;
  /** Captured work and review counts, used to respect intervals after an answer. */
  initialReviewCounts?: ReadonlyMap<string, number>;
}

interface SessionCardIndex {
  byUnit: Map<string, Card[]>;
  unitsByCard: Map<string, SessionDeckContext[]>;
}

function cardsForUnit(cards: Card[], unit: SessionDeckContext): Card[] {
  const { scope } = unit;
  switch (scope.kind) {
    case 'scheduling-unit':
      return cards.filter((card) => card.schedulingUnitId === scope.schedulingUnitId);
    case 'course':
      return cards.filter((card) => card.courseId === scope.courseId);
    case 'lesson':
      return cards.filter(
        (card) => card.primaryLessonId === scope.lessonId || scope.linkedCardIds.has(card.id),
      );
  }
}

/**
 * Build the session context once from scheduling units or explicit scoped units.
 */
export function makeSessionContext(
  units: Array<(SchedulerConfig & { id: string }) | SchedulingUnitRecord | SessionUnit>,
  mode: SessionMode = 'objective',
  initialCards?: Card[],
): SessionContext {
  const map = new Map<string, SessionDeckContext>();
  for (const u of units) {
    const unit: SessionUnit =
      'scope' in u ? u : { config: u, scope: { kind: 'scheduling-unit', schedulingUnitId: u.id } };
    map.set(unitKey(unit.scope), {
      deck: unit.config,
      scope: unit.scope,
      oc: makeObjectiveContext(unit.config, unit.examDateContext),
    });
  }
  const context: SessionContext = { decks: map, mode };
  if (initialCards) {
    const ids = initialCards.map((card) => card.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    context.tieBreakRanks = new Map(ids.map((id, rank) => [id, rank]));
    context.initialReviewCounts = new Map(
      sessionServePool(initialCards, context).map((card) => [card.id, card.reps]),
    );
  }
  return context;
}

/**
 * Index card membership once for a session calculation. The previous implementation
 * filtered the complete card array once per unit, then repeated much of that work
 * while scoring. Direct indexes keep the common deck/course case linear while still
 * supporting cards linked into several lesson units.
 */
function indexSessionCards(cards: Card[], ctx: SessionContext): SessionCardIndex {
  const byUnit = new Map<string, Card[]>();
  const unitsBySchedulingUnit = new Map<string, SessionDeckContext[]>();
  const unitsByCourse = new Map<string, SessionDeckContext[]>();
  const unitsByPrimaryLesson = new Map<string, SessionDeckContext[]>();
  const unitsByLinkedCard = new Map<string, SessionDeckContext[]>();

  const addUnit = (
    map: Map<string, SessionDeckContext[]>,
    key: string,
    unit: SessionDeckContext,
  ) => {
    const entries = map.get(key);
    if (entries) entries.push(unit);
    else map.set(key, [unit]);
  };

  for (const unit of ctx.decks.values()) {
    byUnit.set(unitKey(unit.scope), []);
    switch (unit.scope.kind) {
      case 'scheduling-unit':
        addUnit(unitsBySchedulingUnit, unit.scope.schedulingUnitId, unit);
        break;
      case 'course':
        addUnit(unitsByCourse, unit.scope.courseId, unit);
        break;
      case 'lesson':
        addUnit(unitsByPrimaryLesson, unit.scope.lessonId, unit);
        for (const cardId of unit.scope.linkedCardIds) addUnit(unitsByLinkedCard, cardId, unit);
        break;
    }
  }

  const unitsByCard = new Map<string, SessionDeckContext[]>();
  for (const card of cards) {
    const matches = new Set<SessionDeckContext>();
    if (card.schedulingUnitId) {
      for (const unit of unitsBySchedulingUnit.get(card.schedulingUnitId) ?? []) matches.add(unit);
    }
    if (card.courseId) {
      for (const unit of unitsByCourse.get(card.courseId) ?? []) matches.add(unit);
    }
    if (card.primaryLessonId) {
      for (const unit of unitsByPrimaryLesson.get(card.primaryLessonId) ?? []) matches.add(unit);
    }
    for (const unit of unitsByLinkedCard.get(card.id) ?? []) matches.add(unit);

    if (matches.size === 0) continue;
    const matchedUnits = [...matches];
    unitsByCard.set(card.id, matchedUnits);
    for (const unit of matchedUnits) byUnit.get(unitKey(unit.scope))!.push(card);
  }

  return { byUnit, unitsByCard };
}

/** Apply the eligibility rules for one unit consistently across selection and completion. */
function unitServePool(
  cards: Card[],
  unit: SessionDeckContext,
  ctx: SessionContext,
  now: number,
  courseBudget?: CourseNewCardBudget,
): Card[] {
  const { deck, oc } = unit;
  const { mode } = ctx;
  if (deck.archived) return [];
  const pool =
    mode === 'due'
      ? dueCards(cards, now)
      : mode === 'cram'
        ? availableCards(cards, now)
        : courseBudget
          ? courseBudgetedStudyPool(cards, deck, now, courseBudget, oc.examDateContext)
          : studyPool(cards, deck, now, undefined, cards, oc.examDateContext);
  const initialReviewCounts = ctx.initialReviewCounts;
  if (!initialReviewCounts || mode === 'cram') return pool;
  return pool.filter((card) => {
    const initialReps = initialReviewCounts.get(card.id);
    return (
      initialReps !== undefined &&
      (card.reps <= initialReps || card.due === null || card.due <= now)
    );
  });
}

function indexedUnitsForCard(card: Card, index: SessionCardIndex): SessionDeckContext[] {
  return index.unitsByCard.get(card.id) ?? [];
}

/** Resolve the single unit that should score a card matching more than one unit:
 *  the unit that owns the card (its primaryLessonId) when that unit is amongst
 *  the matches, otherwise whichever matching unit gives it the best (most
 *  urgent/highest) score — so a shared card's priority is deterministic
 *  regardless of unit registration order. */
function resolveScoringUnit(
  card: Card,
  units: SessionDeckContext[],
  scoreFn: (dc: SessionDeckContext) => number,
): SessionDeckContext {
  const owner = units.find(
    (dc) => dc.scope.kind === 'lesson' && dc.scope.lessonId === card.primaryLessonId,
  );
  if (owner) return owner;
  return units.reduce((best, dc) => (scoreFn(dc) > scoreFn(best) ? dc : best));
}

/** The cards a session may serve right now (studyPool per unit, unioned and
 *  deduplicated by card id — a card linked into more than one lesson unit via
 *  LessonCardLink would otherwise be counted once per matching unit).
 *  In cram mode the new-card cap is bypassed so every card is available. */
export function sessionServePool(
  cards: Card[],
  ctx: SessionContext,
  now: number = Date.now(),
): Card[] {
  if (ctx.decks.size === 1) {
    const unit = ctx.decks.values().next().value as SessionDeckContext;
    return unitServePool(cardsForUnit(cards, unit), unit, ctx, now);
  }
  return sessionServePoolFromIndex(indexSessionCards(cards, ctx), ctx, now);
}

function sessionServePoolFromIndex(
  index: SessionCardIndex,
  ctx: SessionContext,
  now: number,
): Card[] {
  const seen = new Set<string>();
  const pool: Card[] = [];
  const courseBudget = courseNewCardBudget(index.byUnit.values());
  for (const unit of ctx.decks.values()) {
    const deckCards = index.byUnit.get(unitKey(unit.scope)) ?? [];
    const eligible = unitServePool(deckCards, unit, ctx, now, courseBudget);
    for (const c of eligible) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      pool.push(c);
    }
  }
  return pool;
}

/**
 * Choose the next card by upcoming deadline, then objective priority.
 * Cram retains its weakest-exam-day-recall ordering.
 */
export function selectNext(
  cards: Card[],
  ctx: SessionContext,
  cooldowns: CooldownMap,
  now: number = Date.now(),
): Card | null {
  const singleUnit =
    ctx.mode !== 'cram' && ctx.decks.size === 1
      ? (ctx.decks.values().next().value as SessionDeckContext)
      : null;
  const index = singleUnit ? null : indexSessionCards(cards, ctx);
  let pool = singleUnit
    ? unitServePool(cardsForUnit(cards, singleUnit), singleUnit, ctx, now)
    : sessionServePoolFromIndex(index!, ctx, now);
  if (pool.length === 0) return null;
  const tieBreak = (a: Card, b: Card) =>
    (ctx.tieBreakRanks?.get(a.id) ?? 0) - (ctx.tieBreakRanks?.get(b.id) ?? 0);

  if (ctx.mode === 'cram') {
    // Exam-eve cram: weakest predicted exam-day card first, across every unit in
    // the session. Cooldown-eligible cards win; otherwise serve the soonest.
    const cramPriority = new Map<string, number>();
    for (const card of pool) {
      const units = indexedUnitsForCard(card, index!);
      const dc =
        units.length <= 1
          ? units[0]
          : resolveScoringUnit(card, units, (unit) => cramScore(card, unit.oc, now));
      if (dc) cramPriority.set(card.id, cramScore(card, dc.oc, now));
    }
    const ordered = pool
      .slice()
      .sort(
        (a, b) => (cramPriority.get(b.id) ?? 0) - (cramPriority.get(a.id) ?? 0) || tieBreak(a, b),
      );
    const ready = ordered.find((c) => (cooldowns.get(c.id) ?? 0) <= 0);
    if (ready) return ready;
    return ordered.reduce((best, c) =>
      (cooldowns.get(c.id) ?? 0) < (cooldowns.get(best.id) ?? 0) ? c : best,
    );
  }

  if (singleUnit && !singleUnit.oc.examDateContext) {
    return selectNextCard(pool, singleUnit.oc, cooldowns, now, tieBreak);
  }

  // Upcoming assessments precede maintenance and later papers. Recall scores
  // order work within the same deadline; cooldowns still space repeated answers.
  const ready = pool.filter((card) => (cooldowns.get(card.id) ?? 0) <= 0);
  const candidates =
    ready.length > 0
      ? ready
      : (() => {
          let soonestCooldown = Infinity;
          for (const card of pool) {
            const cd = cooldowns.get(card.id) ?? 0;
            if (cd < soonestCooldown) soonestCooldown = cd;
          }
          return pool.filter((card) => (cooldowns.get(card.id) ?? 0) === soonestCooldown);
        })();
  const deadlines = new Map<string, number>();
  let earliest = Infinity;
  if (singleUnit) {
    const dates = singleUnit.oc.examDateContext
      ? resolveCardExamDates(candidates, singleUnit.oc.examDateContext, now)
      : undefined;
    const defaultDeadline = isUpcomingExamDate(singleUnit.deck.examDate, now)
      ? singleUnit.deck.examDate
      : Infinity;
    for (let i = 0; i < candidates.length; i += 1) {
      const date = dates ? dates[i] : defaultDeadline;
      const cardDeadline = isUpcomingExamDate(date, now) ? date : Infinity;
      deadlines.set(candidates[i].id, cardDeadline);
      if (cardDeadline < earliest) earliest = cardDeadline;
    }
  } else {
    const unitDeadlines = new Map<SessionDeckContext, Map<string, number>>();
    for (const unit of ctx.decks.values()) {
      const deckCards = index!.byUnit.get(unitKey(unit.scope)) ?? [];
      if (deckCards.length === 0) continue;
      const map = new Map<string, number>();
      if (unit.oc.examDateContext) {
        const dates = resolveCardExamDates(deckCards, unit.oc.examDateContext, now);
        for (let i = 0; i < deckCards.length; i += 1) {
          const date = dates[i];
          map.set(deckCards[i].id, isUpcomingExamDate(date, now) ? date : Infinity);
        }
      } else {
        const d = isUpcomingExamDate(unit.deck.examDate, now) ? unit.deck.examDate : Infinity;
        for (const card of deckCards) map.set(card.id, d);
      }
      unitDeadlines.set(unit, map);
    }
    for (const card of candidates) {
      const units = indexedUnitsForCard(card, index!);
      const deadline = (unit: SessionDeckContext) =>
        unitDeadlines.get(unit)?.get(card.id) ?? Infinity;
      const unit =
        units.length === 1
          ? units[0]
          : resolveScoringUnit(card, units, (candidate) => -deadline(candidate));
      const cardDeadline = deadline(unit);
      deadlines.set(card.id, cardDeadline);
      if (cardDeadline < earliest) earliest = cardDeadline;
    }
  }
  pool = candidates.filter((card) => deadlines.get(card.id) === earliest);

  if (ctx.decks.size === 1) {
    const only = singleUnit ?? (ctx.decks.values().next().value as SessionDeckContext);
    return selectNextCard(pool, only.oc, cooldowns, now, tieBreak);
  }

  // Multi-unit: steady-retention cards (earliest === Infinity) share one universal
  // scale (due reviews in [1, 2] by lowest R(now), new cards at 0), so compare them
  // directly. Upcoming exams normalise each unit's scores to 0..1 weighted by urgency.
  const perUnitPriority = new Map<string, Map<string, number>>();
  const poolIds = new Set(pool.map((card) => card.id));
  for (const dc of ctx.decks.values()) {
    const { deck, scope, oc } = dc;
    const deckCards = (index!.byUnit.get(unitKey(scope)) ?? []).filter((card) =>
      poolIds.has(card.id),
    );
    if (deckCards.length === 0) continue;
    const horizons = cardSchedulingHorizons(deckCards, deck, oc.examDateContext, now);
    const scores = deckCards.map((c, i) => scoreCard(c, oc, now, horizons[i]));
    const values = new Map<string, number>();
    if (earliest === Infinity) {
      deckCards.forEach((c, i) => {
        values.set(c.id, scores[i]);
      });
    } else {
      const min = scores.reduce((a, b) => Math.min(a, b), Infinity);
      const max = scores.reduce((a, b) => Math.max(a, b), -Infinity);
      const span = max - min;
      const degenerate = Math.abs(span) < 1e-9;
      deckCards.forEach((c, i) => {
        const normalised = degenerate ? 0.5 : (scores[i] - min) / span;
        const weight = 1 / (1 + daysUntil(horizons[i], now));
        values.set(c.id, weight * normalised);
      });
    }
    perUnitPriority.set(unitKey(scope), values);
  }

  const priority = new Map<string, number>();
  for (const card of pool) {
    const units = indexedUnitsForCard(card, index!);
    if (units.length === 0) continue;
    const dc =
      units.length === 1
        ? units[0]
        : resolveScoringUnit(
            card,
            units,
            (u) => perUnitPriority.get(unitKey(u.scope))?.get(card.id) ?? -Infinity,
          );
    priority.set(card.id, perUnitPriority.get(unitKey(dc.scope))?.get(card.id) ?? 0);
  }

  let bestEligible: Card | null = null;
  let bestEligiblePriority = -Infinity;
  let bestCooldownCard: Card = pool[0];
  let bestCooldown = Infinity;
  let bestCooldownPriority = -Infinity;

  for (const card of pool) {
    const p = priority.get(card.id) ?? 0;
    const cd = cooldowns.get(card.id) ?? 0;
    if (cd <= 0) {
      if (
        bestEligible === null ||
        p > bestEligiblePriority ||
        (p === bestEligiblePriority && tieBreak(card, bestEligible) < 0)
      ) {
        bestEligible = card;
        bestEligiblePriority = p;
      }
    } else if (bestEligible === null) {
      if (
        cd < bestCooldown ||
        (cd === bestCooldown &&
          (p > bestCooldownPriority ||
            (p === bestCooldownPriority && tieBreak(card, bestCooldownCard) < 0)))
      ) {
        bestCooldownCard = card;
        bestCooldown = cd;
        bestCooldownPriority = p;
      }
    }
  }
  return bestEligible ?? bestCooldownCard;
}

/** Finish when captured work is cleared, or the remaining exam objective is met. */
export function sessionComplete(
  cards: Card[],
  ctx: SessionContext,
  now: number = Date.now(),
): boolean {
  if (ctx.mode === 'due' || ctx.initialReviewCounts) {
    if (sessionServePool(cards, ctx, now).length === 0) return true;
    if (ctx.mode === 'due') return false;
  }
  if (ctx.decks.size === 1) {
    const unit = ctx.decks.values().next().value as SessionDeckContext;
    const served = unitServePool(cardsForUnit(cards, unit), unit, ctx, now);
    return served.length > 0 && isObjectiveComplete(served, unit.oc, now);
  }
  const index = indexSessionCards(cards, ctx);
  const courseBudget = courseNewCardBudget(index.byUnit.values());
  let anyPoolNonEmpty = false;
  for (const unit of ctx.decks.values()) {
    const served = unitServePool(
      index.byUnit.get(unitKey(unit.scope)) ?? [],
      unit,
      ctx,
      now,
      courseBudget,
    );
    if (served.length > 0) anyPoolNonEmpty = true;
    if (!isObjectiveComplete(served, unit.oc, now)) return false;
  }
  return anyPoolNonEmpty;
}

/**
 * Combined session progress (0..1): a card-weighted mean of each unit's objective
 * progress over its available cards (not suspended/buried). For a single unit this
 * is exactly that unit's progress, consistent with the dashboard denominator.
 */
export function sessionProgress(
  cards: Card[],
  ctx: SessionContext,
  now: number = Date.now(),
): number | null {
  if (ctx.decks.size === 1) {
    const unit = ctx.decks.values().next().value as SessionDeckContext;
    const available = availableCards(cardsForUnit(cards, unit), now);
    return available.length > 0
      ? progressValue(available, unit.deck, now, unit.oc.examDateContext)
      : 1;
  }
  const index = indexSessionCards(cards, ctx);
  let total = 0;
  let acc = 0;
  for (const { deck, scope, oc } of ctx.decks.values()) {
    const available = availableCards(index.byUnit.get(unitKey(scope)) ?? [], now);
    if (available.length === 0) continue;
    const value = progressValue(available, deck, now, oc.examDateContext);
    if (value === null) return null;
    acc += value * available.length;
    total += available.length;
  }
  return total ? acc / total : 1;
}

/** The latest in-session answer to a card. */
export type SessionCardAnswer = 'correct' | 'wrong';

/**
 * Work cleared in this session (0..1), over the cards it started with; predicted
 * recall remains sessionProgress. A card counts as cleared once it has been answered
 * in this session, whatever the grade, once it leaves study (suspended, buried or
 * deleted), or when the session stops serving it unanswered. A failed card's retry
 * coming due later never takes the bar backwards, and cards admitted after the
 * session started never count. A reached review limit ends the session rather than
 * changing this value.
 */
export function sessionCompletionProgress(
  cards: Card[],
  ctx: SessionContext,
  answers: ReadonlyMap<string, SessionCardAnswer> = new Map(),
  now: number = Date.now(),
): number {
  const initial = ctx.initialReviewCounts;
  const total = initial?.size ?? 0;
  if (!initial || total === 0) return 1;
  const served = new Set(sessionServePool(cards, ctx, now).map((card) => card.id));
  const present = new Map(cards.map((card) => [card.id, card]));
  let outstanding = 0;
  for (const id of initial.keys()) {
    const card = present.get(id);
    if (!card || !isAvailable(card, now) || answers.has(id)) continue;
    if (served.has(id)) outstanding += 1;
  }
  return 1 - outstanding / total;
}
