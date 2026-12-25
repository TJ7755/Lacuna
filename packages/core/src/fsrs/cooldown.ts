// Queue cooldown slotting. When a card is failed (g = 1) it is given a cooldown so it
// is not immediately re-shown, preventing repetitive spamming of failed cards.
// Cooldowns live in memory for the duration of a Learn session only.

import { scoreCard, type ObjectiveContext } from '@lacuna/core/fsrs/objective';
import { cardSchedulingHorizons } from '@lacuna/core/fsrs/horizon';
import type { Card } from '@lacuna/core/db/types';

/** Default maximum cooldown, scaled down for very small decks (size - 1, floored at 0). */
const DEFAULT_COOLDOWN = 5;

function maxCooldown(deckSize: number): number {
  if (deckSize >= 6) return DEFAULT_COOLDOWN;
  return Math.max(deckSize - 1, 0);
}

/** Per-session cooldown bookkeeping keyed by card id. */
export type CooldownMap = Map<string, number>;

/** Apply a cooldown to a just-failed card. */
export function applyCooldown(cooldowns: CooldownMap, cardId: string, deckSize: number): void {
  cooldowns.set(cardId, maxCooldown(deckSize));
}

/**
 * Select the next card to present from the Delta-R-sorted queue.
 *
 * Cards with an active cooldown (> 0) are skipped. After a card is reviewed, every
 * other card's cooldown is decremented by one (see decrementCooldowns). If every
 * remaining card is still on cooldown, the one closest to becoming eligible
 * (lowest remaining cooldown, then highest objective score) is served so the
 * session never stalls. Ordering always follows the deck's exam objective.
 */
export function selectNextCard(
  cards: Card[],
  oc: ObjectiveContext,
  cooldowns: CooldownMap,
  now: number = Date.now(),
  tieBreak?: (a: Card, b: Card) => number,
): Card | null {
  if (cards.length === 0) return null;

  const beats = (card: Card, score: number, bestCard: Card | null, bestScore: number): boolean => {
    if (bestCard === null) return true;
    if (score !== bestScore) return score > bestScore;
    return tieBreak !== undefined && tieBreak(card, bestCard) < 0;
  };

  let bestEligible: Card | null = null;
  let bestEligibleScore = -Infinity;

  // Fallback when every card is on cooldown: lowest remaining cooldown, then highest score.
  let bestCooldownCard: Card | null = null;
  let bestCooldown = Infinity;
  let bestCooldownScore = -Infinity;

  const horizons = cardSchedulingHorizons(cards, oc.deck, oc.examDateContext, now);

  for (let i = 0; i < cards.length; i += 1) {
    const card = cards[i];
    const cd = cooldowns.get(card.id) ?? 0;
    if (cd <= 0) {
      const score = scoreCard(card, oc, now, horizons[i]);
      if (beats(card, score, bestEligible, bestEligibleScore)) {
        bestEligible = card;
        bestEligibleScore = score;
      }
    } else if (bestEligible === null && cd <= bestCooldown) {
      const score = scoreCard(card, oc, now, horizons[i]);
      if (cd < bestCooldown || beats(card, score, bestCooldownCard, bestCooldownScore)) {
        bestCooldownCard = card;
        bestCooldown = cd;
        bestCooldownScore = score;
      }
    }
  }

  return bestEligible ?? bestCooldownCard ?? cards[0];
}

/**
 * Decrement every other card's cooldown by one after `reviewedCardId` is reviewed.
 * The reviewed card keeps whatever cooldown was just assigned to it (if any).
 *
 * Note: cooldowns are session-scoped, so this naturally applies across every deck
 * in a multi-deck session, matching SPEC §10.
 */
export function decrementCooldowns(cooldowns: CooldownMap, reviewedCardId: string): void {
  for (const [id, value] of cooldowns) {
    if (id === reviewedCardId) continue;
    const next = value - 1;
    if (next <= 0) cooldowns.delete(id);
    else cooldowns.set(id, next);
  }
}
